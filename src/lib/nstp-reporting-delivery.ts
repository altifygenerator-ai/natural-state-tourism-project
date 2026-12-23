import { randomUUID } from "node:crypto";
import { db, rpc, sendMail, emailAddress, ORIGIN, unsubscribeSignature, reportCampaignSignature } from "@/lib/nstp-directory";
import { recipientDecision, type OwnerPreference, type ContactRecord, type IdentityMember, type BusinessStatus } from "@/lib/nstp-reporting-eligibility";
import { summarize, type ReportingRow } from "@/lib/nstp-reporting-summary";
import { performancePreview } from "@/lib/nstp-reporting-email";
type Job={id:string;month:string;identity_id:string;business_id:string;contact_id:string;email:string;subject:string;html:string;plain_text:string;unsubscribe_url:string;attempts:number;status:string;first_attempt_at:string};
async function getAll<T>(table:string,params:Record<string,string>){
 const all:T[]=[];
 for(let offset=0;offset<100000;offset+=500){
  const batch=await db<T[]>(table,"GET",{...params,limit:"500",offset:String(offset)});
  all.push(...batch);if(batch.length<500)return all;
 }
 throw Error("Reporting data limit exceeded");
}
async function eligibility(identity:string,month:string){
 const [members,rows,preferences,controls]=await Promise.all([
  getAll<IdentityMember>("nstp_reporting_identity_members",{identity_id:"eq."+identity,select:"identity_id,business_id",order:"business_id.asc"}),
  getAll<ReportingRow>("nstp_reporting_monthly_stats",{identity_id:"eq."+identity,month:"eq."+month,select:"*",order:"placement_id.asc,placement_type.asc,paid_verified.asc,category.asc"}),
  db<{excluded:boolean}[]>("nstp_reporting_preferences","GET",{identity_id:"eq."+identity,select:"excluded",limit:"1"}),
  db<{minimum_impressions:number;minimum_clicks:number}[]>("nstp_reporting_controls","GET",{id:"eq.1",select:"minimum_impressions,minimum_clicks",limit:"1"})
 ]);
 if(!controls.length)throw Error("Reporting controls missing");
 const summary=summarize(rows),paid=rows.some(r=>r.placement_type==="paid"&&r.paid_verified);
 if(!members.length)return {decision:{eligible:false,reason:"No member listings"} as ReturnType<typeof recipientDecision>,summary,paid};
 // Read directory contact states and suppressions across businesses to catch
 // shared-address opt-outs, but never return them from the public API.
 const [owners,contacts,businesses,suppressed]=await Promise.all([
  getAll<OwnerPreference>("nstp_business_owners",{select:"business_id,email,monthly_report_opt_in",order:"business_id.asc,email.asc"}),
  getAll<ContactRecord>("nstp_business_contacts",{select:"id,business_id,email,review_status",order:"id.asc"}),
  getAll<BusinessStatus>("nstp_businesses",{select:"id,status",order:"id.asc"}),
  getAll<{email:string}>("nstp_suppression",{select:"email",order:"email.asc"})
 ]);
 return {summary,paid,decision:recipientDecision({identity,members,owners,contacts,businesses,suppressed:suppressed.map(s=>s.email),summary,paid,minImpressions:controls[0].minimum_impressions,minClicks:controls[0].minimum_clicks,excluded:preferences[0]?.excluded===true})};
}
export async function prepareReportDraft(identity:string,month:string) {
 const {decision,summary,paid}=await eligibility(identity,month);
 if(!decision.eligible||!decision.recipient)return {prepared:false,reason:decision.reason};
 const postal=process.env.NSTP_POSTAL_ADDRESS?.trim();
 if(!postal)return {prepared:false,reason:"Verified postal address required"};
 const r=decision.recipient;
 const name=await db<{display_name:string}[]>("nstp_reporting_businesses","GET",{id:"eq."+identity,select:"display_name",limit:"1"});
 if(!name.length)return {prepared:false,reason:"Business not found"};
 const prev=new Date(month+"T12:00:00Z");prev.setUTCMonth(prev.getUTCMonth()-1);
 const previous=await getAll<ReportingRow>("nstp_reporting_monthly_stats",{identity_id:"eq."+identity,month:"eq."+prev.toISOString().slice(0,10),select:"*",order:"placement_id.asc,placement_type.asc,paid_verified.asc,category.asc"});
 const unsubscribeUrl=ORIGIN+"/api/directory/unsubscribe?c="+encodeURIComponent(r.contactId)+"&s="+encodeURIComponent(unsubscribeSignature(r.contactId));
 const id=randomUUID();
 const campaign=id+"."+reportCampaignSignature(id);
 const content=performancePreview({name:name[0].display_name,month,summary,previous:previous.length?summarize(previous):null,paid,listingId:r.businessId,postal,delivery:{unsubscribeUrl,campaign}});
 // Immutable draft snapshot. Never overwrite an approved or attempted message.
 const created=await db<{id:string}[]>("nstp_reporting_deliveries","POST",{on_conflict:"month,identity_id"},[{id,month,identity_id:identity,business_id:r.businessId,contact_id:r.contactId,email:r.email,subject:content.subject,html:content.html,plain_text:content.text,unsubscribe_url:unsubscribeUrl,status:"draft"}],"resolution=ignore-duplicates,return=representation");
 return {prepared:created.length>0,reason:created.length?"Draft prepared; not approved for sending":"A snapshot already exists"};
}
export function reportingDeliveryEnabled(){
 return process.env.NSTP_MONTHLY_REPORTS_ENABLED==="true"&&process.env.NSTP_MONTHLY_REPORTS_APPROVED==="true"&&process.env.NSTP_REPORTING_V2_DELIVERY_APPROVED==="true";
}
async function finish(job:Job,values:Record<string,unknown>){
 return db("nstp_reporting_deliveries","PATCH",{id:"eq."+job.id,status:"eq.sending",attempts:"eq."+job.attempts},{...values,lease_until:null,updated_at:new Date().toISOString()});
}
export async function deliverApprovedReports(limit=3) {
 // Unscheduled until explicit approval; cannot send drafts, and no API exposes
 // approval or activation. Recheck preference and suppression on every attempt.
 if(!reportingDeliveryEnabled())return {accepted:0,failed:0,skipped:0};
 if(!process.env.RESEND_API_KEY||!process.env.NSTP_MAIL_FROM||!process.env.NSTP_POSTAL_ADDRESS?.trim()||!process.env.RESEND_WEBHOOK_SECRET)throw Error("Reporting delivery configuration incomplete");
 let accepted=0,failed=0,skipped=0;
 for(let i=0;i<Math.max(0,Math.min(limit,3));i++){
  const [job]=await rpc<Job[]>("nstp_reserve_reporting_delivery",{});
  if(!job)break;
  try{
   const {decision}=await eligibility(job.identity_id,job.month),r=decision.recipient;
   if(!reportingDeliveryEnabled()||!decision.eligible||!r||r.email!==job.email||r.contactId!==job.contact_id||r.businessId!==job.business_id||!emailAddress(job.email)){
    await finish(job,{status:"cancelled",error_code:"eligibility_changed"});skipped++;continue;
   }
   const expected=ORIGIN+"/api/directory/unsubscribe?c="+encodeURIComponent(r.contactId)+"&s="+encodeURIComponent(unsubscribeSignature(r.contactId));
   if(job.unsubscribe_url!==expected||!job.html.includes("Unsubscribe")||!job.plain_text.includes(expected)||!job.plain_text.includes(process.env.NSTP_POSTAL_ADDRESS.trim())){
    await finish(job,{status:"review_required",error_code:"snapshot_or_sender_changed"});failed++;continue;
   }
   const response=await sendMail(job.email,job.subject,job.html,{text:job.plain_text,unsubscribeUrl:job.unsubscribe_url,idempotencyKey:"nstp-v2-report-"+job.id});
   if(!response.id)throw Error("Missing provider ID");
   await finish(job,{status:"accepted",provider_id:response.id,delivery_status:"accepted",error_code:null});accepted++;
  }catch(err){
   const code=err instanceof Error?err.message.match(/^Email provider returned (\d{3})$/)?.[1]:undefined;
   const status=code?Number(code):0;
   const permanent=status>=400&&status<500&&status!==429&&status!==409&&status!==408;
   const retry=!permanent&&status!==409&&job.attempts<3&&Date.now()-Date.parse(job.first_attempt_at)<23*3600000;
   await finish(job,{status:permanent?"failed":retry?"retry":"review_required",error_code:code?"provider_"+code:"delivery_uncertain",next_attempt_at:retry?new Date(Date.now()+Math.min(60,5*2**job.attempts)*60000).toISOString():null});failed++;
  }
 }
 return {accepted,failed,skipped};
}
