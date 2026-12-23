import { NextRequest, NextResponse } from "next/server";
import { adminAllowed, db, rpc, UUID } from "@/lib/nstp-directory";
import { lastCompletedMonth } from "@/lib/nstp-monthly";
import { summarize, comparablePlacements, COMPARISON_METHOD, type ReportingRow } from "@/lib/nstp-reporting-summary";
import { recipientDecision, type IdentityMember, type OwnerPreference, type ContactRecord, type BusinessStatus } from "@/lib/nstp-reporting-eligibility";
import { prepareReportDraft } from "@/lib/nstp-reporting-delivery";
import { performancePreview } from "@/lib/nstp-reporting-email";
export const runtime="nodejs";
const privateHeaders={"Cache-Control":"private, no-store"};
const validMonth=(v:string)=>/^\d{4}-(0[1-9]|1[0-2])-01$/.test(v)&&v<=lastCompletedMonth();
type Identity={id:string;display_name:string};
async function all<T>(table:string,params:Record<string,string>) {
 const rows:T[]=[];
 // Do not silently truncate data at PostgREST's usual 1,000-row maximum.
 for(let offset=0;offset<100000;offset+=500) {
  const chunk=await db<T[]>(table,"GET",{...params,limit:"500",offset:String(offset)});
  rows.push(...chunk);if(chunk.length<500)return rows;
 }
 throw Error("Reporting page bound exceeded");
}
async function monthRows(month:string,identity?:string) {
 return all<ReportingRow>("nstp_reporting_monthly_stats",{month:"eq."+month,select:"*",order:"identity_id.asc,placement_id.asc,placement_type.asc,paid_verified.asc,category.asc",...(identity?{identity_id:"eq."+identity}:{})});
}
export async function GET(req:NextRequest) {
 if(!adminAllowed(req))return NextResponse.json({error:"Unauthorized"},{status:401});
 const month=req.nextUrl.searchParams.get("month")||lastCompletedMonth(),identity=req.nextUrl.searchParams.get("identity")||"";
 if(!validMonth(month)||(identity&&!UUID.test(identity)))return NextResponse.json({error:"Choose a completed month and valid business."},{status:400});
 try {
  const [rows,identities,run]=await Promise.all([monthRows(month,identity||undefined),all<Identity>("nstp_reporting_businesses",{select:"id,display_name",order:"id.asc",...(identity?{id:"eq."+identity}:{})}),db("nstp_reporting_month_runs","GET",{month:"eq."+month,select:"*",limit:"1"})]);
  const [members,owners,contacts,statuses,suppressed,prefs,control,jobs]=await Promise.all([
   all<IdentityMember>("nstp_reporting_identity_members",{select:"identity_id,business_id",order:"business_id.asc"}),
   all<OwnerPreference>("nstp_business_owners",{select:"business_id,email,monthly_report_opt_in",order:"business_id.asc,email.asc"}),
   all<ContactRecord>("nstp_business_contacts",{select:"id,business_id,email,review_status",order:"id.asc"}),
   all<BusinessStatus>("nstp_businesses",{select:"id,status",order:"id.asc"}),
   all<{email:string}>("nstp_suppression",{select:"email",order:"email.asc"}),
   all<{identity_id:string;excluded:boolean}>("nstp_reporting_preferences",{select:"identity_id,excluded",order:"identity_id.asc"}),
   db<{minimum_impressions:number;minimum_clicks:number}[]>("nstp_reporting_controls","GET",{id:"eq.1",select:"minimum_impressions,minimum_clicks",limit:"1"}),
   all<{id:string;identity_id:string;status:string;delivery_status:string|null;error_code:string|null}>("nstp_reporting_deliveries",{month:"eq."+month,select:"id,identity_id,status,delivery_status,error_code",order:"id.asc"})
  ]);
  if(!control.length)throw Error("Reporting controls missing");
  const businesses=identities.map(b=>{
   const own=rows.filter(r=>r.identity_id===b.id),summary=summarize(own);
   const decision=recipientDecision({identity:b.id,members,owners,contacts,businesses:statuses,suppressed:suppressed.map(x=>x.email),summary,paid:own.some(r=>r.placement_type==="paid"&&r.paid_verified),minImpressions:control[0].minimum_impressions,minClicks:control[0].minimum_clicks,excluded:prefs.some(p=>p.identity_id===b.id&&p.excluded)});
   // Never include a recipient address, owner identity or contact ID in reporting traffic.
   return {...b,summary,categories:[...new Set(own.map(r=>r.category))],placementTypes:[...new Set(own.map(r=>r.placement_type==="paid"&&r.paid_verified?"featured":r.placement_type==="editorial"?"standard":"unverified"))],excluded:prefs.some(p=>p.identity_id===b.id&&p.excluded),eligibility:{eligible:decision.eligible,reason:decision.reason}};
  });
  if(identity) {
   const b=businesses[0];if(!b)return NextResponse.json({error:"Business not found"},{status:404});
   const prev=new Date(month+"T12:00:00Z");prev.setUTCMonth(prev.getUTCMonth()-1);
   const earlier=await monthRows(prev.toISOString().slice(0,10),identity);
   const members=await db<{business_id:string}[]>("nstp_reporting_identity_members","GET",{identity_id:"eq."+identity,select:"business_id",order:"business_id.asc",limit:"1"});
   const paid=rows.some(r=>r.placement_type==="paid"&&r.paid_verified);
   return NextResponse.json({month,business:b,placements:rows,run,preview:performancePreview({name:b.display_name,month,summary:b.summary,previous:earlier.length?summarize(earlier):null,paid,listingId:members[0]?.business_id||null,postal:process.env.NSTP_POSTAL_ADDRESS||null}),delivery:"disabled"},{headers:privateHeaders});
  }
  const attribution=await all<{delivery_id:string;action:string}>("nstp_reporting_attribution",{select:"delivery_id,action",order:"delivery_id.asc,action.asc"});
  const jobIds=new Set(jobs.map(j=>j.id));
  const attributed=attribution.filter(a=>jobIds.has(a.delivery_id));
  const deliverySummary={drafts:jobs.filter(j=>j.status==="draft").length,accepted:jobs.filter(j=>j.status==="accepted").length,delivered:jobs.filter(j=>j.delivery_status==="delivered").length,failed:jobs.filter(j=>["failed","review_required"].includes(j.status)||["bounced","complained","suppressed","failed"].includes(j.delivery_status||"")).length,listingEngaged:attributed.filter(a=>a.action==="listing_engaged").length,advertisingEngaged:attributed.filter(a=>a.action==="advertising_engaged").length,inquiries:attributed.filter(a=>a.action==="inquiry_submitted").length,unsubscribed:contacts.filter(c=>c.review_status==="unsubscribed").length};
  return NextResponse.json({month,businesses,deliverySummary,controls:control[0],network:summarize(rows),run,eligibleCount:businesses.filter(b=>b.eligibility.eligible).length,comparisons:comparablePlacements(rows),methodology:COMPARISON_METHOD,delivery:"disabled"},{headers:privateHeaders});
 } catch {return NextResponse.json({error:"Reporting schema or month unavailable."},{status:503,headers:privateHeaders});}
}
export async function POST(req:NextRequest) {
 if(!adminAllowed(req))return NextResponse.json({error:"Unauthorized"},{status:401});
 const body=await req.json().catch(()=>null);
 if(!body||typeof body.month!=="string"||!validMonth(body.month))return NextResponse.json({error:"Choose a completed month."},{status:400});
 try {
  if(body.action==="controls"){
    if(!Number.isInteger(body.minImpressions)||!Number.isInteger(body.minClicks)||body.minImpressions<1||body.minImpressions>100000||body.minClicks<1||body.minClicks>100000)return NextResponse.json({error:"Invalid thresholds."},{status:400});
    await db("nstp_reporting_controls","PATCH",{id:"eq.1"},{minimum_impressions:body.minImpressions,minimum_clicks:body.minClicks});
    return NextResponse.json({updated:true,delivery:"disabled"},{headers:privateHeaders});
  }
  if(body.action==="exclude"){
    if(typeof body.identity!=="string"||!UUID.test(body.identity)||typeof body.excluded!=="boolean")return NextResponse.json({error:"Invalid exclusion."},{status:400});
    await db("nstp_reporting_preferences","POST",{on_conflict:"identity_id"},[{identity_id:body.identity,excluded:body.excluded,updated_at:new Date().toISOString()}],"resolution=merge-duplicates,return=minimal");
    return NextResponse.json({updated:true,delivery:"disabled"},{headers:privateHeaders});
  }
  if(body.action==="draft"){
   if(typeof body.identity!=="string"||!UUID.test(body.identity))return NextResponse.json({error:"Invalid business."},{status:400});
   return NextResponse.json({...await prepareReportDraft(body.identity,body.month),delivery:"disabled"},{headers:privateHeaders});
  }
  const placementRows=await rpc<number>("nstp_rollup_reporting_month",{p_month:body.month});
  return NextResponse.json({placementRows,delivery:"disabled"},{headers:privateHeaders});
 }catch{return NextResponse.json({error:"Unable to compute reporting month."},{status:503,headers:privateHeaders});}
}
