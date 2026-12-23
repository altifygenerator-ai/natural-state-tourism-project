/* eslint-disable @typescript-eslint/no-require-imports */
const test=require("node:test"),assert=require("node:assert/strict"),ts=require("typescript"),fs=require("node:fs"),vm=require("node:vm");
const config={NSTP_MONTHLY_REPORTS_ENABLED:"true",NSTP_MONTHLY_REPORTS_APPROVED:"true",NSTP_REPORTING_V2_DELIVERY_APPROVED:"true",RESEND_API_KEY:"fixture",NSTP_MAIL_FROM:"fixture",NSTP_POSTAL_ADDRESS:"Fixture postal address",RESEND_WEBHOOK_SECRET:"fixture"};
const ORIGIN="https://www.naturalstatetourismproject.org",url=ORIGIN+"/api/directory/unsubscribe?c=c&is=ignored";
function fixture(options={}){
 const calls=[],writes=[];
 const campaign="fixture.signature";
 const unsubscribe=ORIGIN+"/api/directory/unsubscribe?c=c&s=fixture";
 const job={id:"j",identity_id:"i",business_id:"b",contact_id:"c",email:"owner@example.test",month:"2026-11-01",subject:"Fixture",html:"Unsubscribe",plain_text:"Fixture postal address "+unsubscribe,unsubscribe_url:unsubscribe,status:"sending",attempts:options.attempts||1,first_attempt_at:new Date().toISOString()};
 const directory={ORIGIN,unsubscribeSignature:()=>"fixture",reportCampaignSignature:()=>"signature",validReportCampaign:()=>true,emailAddress:x=>x,escapeHtml:x=>String(x).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;"),rpc:async()=>{calls.push("reserve");return calls.filter(x=>x==="reserve").length===1?[job]:[];},db:async(table,method,params,body)=>{if(method==="PATCH"||method==="POST"){writes.push({table,method,body});return [{id:"fixture"}];}
 const rows={nstp_reporting_identity_members:[{identity_id:"i",business_id:"b"}],nstp_reporting_monthly_stats:[{month:"2026-11-01",identity_id:"i",placement_id:"p",site:"example.com",page_path:"/",placement_key:"card",placement_type:"editorial",paid_verified:false,category:"Dining",coverage:"verified",listing_impressions:40,profile_views:0,website_clicks:5,phone_clicks:0,email_clicks:0,directions_clicks:0,booking_clicks:0,social_clicks:0,spotlight_views:0}],nstp_reporting_preferences:[],nstp_reporting_controls:[{minimum_impressions:20,minimum_clicks:1}],nstp_business_owners:[{business_id:"b",email:job.email,monthly_report_opt_in:true}],nstp_business_contacts:[{id:"c",business_id:"b",email:job.email,review_status:"approved"}],nstp_businesses:[{id:"b",status:"active"}],nstp_suppression:options.suppressed?[{email:job.email}]:[],nstp_reporting_businesses:[{display_name:"Fixture <Business>"}],nstp_reporting_deliveries:[{id:"j"}]};
 return rows[table]||[];
 },sendMail:async(...args)=>{calls.push(["send",...args]);if(options.providerError)throw new Error(options.providerError);return {id:"provider-id"};}};
 const context=vm.createContext({process:{env:{...config,...options.env}},console,Date,Error});
 const cache={};
 function load(name){
 if(name==="@/lib/nstp-directory")return directory;
 if(name==="node:crypto")return require("node:crypto");
 if(cache[name])return cache[name];
 const path=name.replace("@/lib/","src/lib/")+".ts";
 const output=ts.transpileModule(fs.readFileSync(path,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const m={exports:{}};cache[name]=m.exports;vm.runInContext("(function(exports,require){"+output+"})",context)(m.exports,load);return m.exports;
 }
 return {load,calls,writes,job,campaign,url};
}
test("disabled flags cannot reserve or send",async()=>{const f=fixture({env:{NSTP_REPORTING_V2_DELIVERY_APPROVED:"false"}});const r=await f.load("@/lib/nstp-reporting-delivery").deliverApprovedReports();assert.equal(r.accepted,0);assert.equal(f.calls.length,0);});
test("approved job checks eligible recipient, sends exact payload with stable key",async()=>{const f=fixture();const r=await f.load("@/lib/nstp-reporting-delivery").deliverApprovedReports(1);assert.equal(r.accepted,1);const send=f.calls.find(x=>Array.isArray(x));assert.equal(send[1],f.job.email);assert.equal(send[4].idempotencyKey,"nstp-v2-report-j");assert.equal(f.writes[0].body.status,"accepted");});
test("retryable provider failure vs permanent vs exhausted",async()=>{for(const [message,attempts,expected] of [["Email provider returned 429",1,"retry"],["Email provider returned 422",1,"failed"],["Email provider returned 503",3,"review_required"]]){const f=fixture({providerError:message,attempts});await f.load("@/lib/nstp-reporting-delivery").deliverApprovedReports(1);assert.equal(f.writes[0].body.status,expected);}});
test("suppression after approval blocks send immediately",async()=>{const f=fixture({suppressed:true});const r=await f.load("@/lib/nstp-reporting-delivery").deliverApprovedReports(1);assert.equal(r.skipped,1);assert.equal(f.calls.filter(Array.isArray).length,0);assert.equal(f.writes[0].body.status,"cancelled");});
test("draft snapshot escapes name and includes privacy-safe campaign/unsubscribe, never sends",async()=>{const f=fixture();const r=await f.load("@/lib/nstp-reporting-delivery").prepareReportDraft("i","2026-11-01");assert.equal(r.prepared,true);const d=f.writes[0].body[0];assert.equal(d.status,"draft");assert.match(d.html,/Fixture &lt;Business&gt;/);assert.match(d.html,/report=/);assert.match(d.plain_text,/unsubscribe/);assert.equal(f.calls.length,0);});
