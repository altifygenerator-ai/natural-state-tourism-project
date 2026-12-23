/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
function load(path, mappings = {}) {
  const code = ts.transpileModule(fs.readFileSync(path, "utf8"), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true
  }}).outputText;
  const compiledModule = { exports: {} };
  new Function("require","module","exports",code)(
    name => Object.prototype.hasOwnProperty.call(mappings,name) ? mappings[name] : require(name),
    compiledModule, compiledModule.exports
  );
  return compiledModule.exports;
}
const directory = load("src/lib/nstp-directory.ts");
process.env.NSTP_TOKEN_SECRET = "testing-signing-key-".repeat(3);
const captured = [];
const metrics = load("src/lib/nstp-metrics.ts", { "@/lib/nstp-directory": {
  ...directory, db: async (table,method,params,body) => {
    captured.push({table,method,params,body}); return [];
  }
}});
test("only known guide origins can contribute to network reports",()=>{
  assert.equal(metrics.allowedSite("https://www.glenwoodarkansas.org"),"glenwoodarkansas.org");
  assert.equal(metrics.allowedSite("https://hotspringsarkansas.org"),"hotspringsarkansas.org");
  assert.equal(metrics.allowedSite("https://murfreesboroarkansas.org.attacker.tld"),null);
  assert.equal(metrics.allowedSite("javascript:bad"),null);
  assert.equal(metrics.allowedSite(null),null);
});
test("URL matching excludes tracking parameters and private destinations",()=>{
  assert.equal(metrics.canonicalWebsite("https://www.example.org/visitor/?utm_source=guide"),"example.org/visitor");
  assert.equal(metrics.canonicalWebsite("https://example.org/visitor"),"example.org/visitor");
  assert.equal(metrics.canonicalWebsite("http://localhost/"),null);
});
test("bot and prefetch requests are not counted",()=>{
  const make = a => ({headers:{get:key=>key==="user-agent"?a:null}});
  assert.equal(metrics.isLikelyAutomated(make("Googlebot/2.1")),true);
  assert.equal(metrics.isLikelyAutomated(make("Mozilla/5.0 Chrome/120.0")),false);
  assert.equal(metrics.isLikelyAutomated({headers:{get:key=>key==="purpose"?"prefetch":"Mozilla/5.0"}}),true);
});
test("tracked events store neither raw IP nor user-agent",async()=>{
  captured.length=0;
  const req={headers:{get:key=>key==="x-forwarded-for"?"203.0.113.28":key==="user-agent"?"Mozilla/5.0":null}};
  assert.equal(await metrics.recordSiteView(req,"glenwoodarkansas.org","/restaurants"),true);
  assert.equal(await metrics.recordBusinessInteraction(req,"17f9cd1e-2db5-4f12-8aa3-443cd5e40123",
    "website_click","glenwoodarkansas.org","city-guide-external"),true);
  assert.equal(captured.length,2);
  const json=JSON.stringify(captured);
  assert.ok(!json.includes("203.0.113.28"));assert.ok(!json.includes("Mozilla"));
  assert.equal(captured[0].table,"nstp_site_pageviews");
  assert.equal(captured[1].table,"nstp_business_interactions");
});
test("restricted paths are not counted as guide pageviews",async()=>{
  const req={headers:{get:()=>null}};
  assert.equal(await metrics.recordSiteView(req,"glenwoodarkansas.org","/owner"),false);
  assert.equal(await metrics.recordSiteView(req,"glenwoodarkansas.org","/api/test"),false);
});
const monthly = load("src/lib/nstp-monthly.ts", { "@/lib/nstp-directory": directory });
test("monthly reporting uses completed months and handles January",()=>{
  assert.equal(monthly.lastCompletedMonth(new Date("2026-01-05T00:00:00Z")),"2025-12-01");
  assert.equal(monthly.lastCompletedMonth(new Date("2026-11-14T12:00:00Z")),"2026-10-01");
});
test("report distinguishes business referrals from whole guide traffic",()=>{
  const html=monthly.reportHtml("A&B <Inn>","Glenwood","2026-10-01",
    {month:"2026-10-01",profile_views:42,website_clicks:11,phone_clicks:3},
    1200,"17f9cd1e-2db5-4f12-8aa3-443cd5e40123");
  assert.ok(html.includes("A&amp;B &lt;Inn&gt;"));
  assert.ok(!html.includes("A&B <Inn>"));
  assert.ok(html.includes("1,200"));
  assert.ok(html.includes("not</strong> visits to your individual business"));
  assert.ok(html.includes("do not prove unique visitors"));
});

const destinations=load("src/lib/nstp-reporting-destinations.ts",{"@/lib/nstp-directory":directory,"./nstp-reporting-destinations.json":require("../src/lib/nstp-reporting-destinations.json")});
// V2 isolates gesture/visibility facts from historical redirect requests.
const fixtureId="17f9cd1e-2db5-4f12-8aa3-443cd5e40123";
const placementId="456789ab-1234-4567-8abc-123456789abc";
const canonicalId="12345678-1234-4567-8abc-123456789abc";
const v2Calls=[];
const v2=load("src/lib/nstp-reporting-tracking.ts",{"@/lib/nstp-directory":{...directory,rpc:async()=>false,db:async(table,method,params,body)=>{
  v2Calls.push({table,method,params,body});
  if(table==='nstp_reporting_placements')return [{id:placementId,identity_id:canonicalId,business_id:fixtureId,site:'naturalstatetourismproject.org',page_path:'/businesses',placement_key:'directory-card',placement_type:'editorial',category:'Lodging'}];
  if(table==='nstp_businesses')return [{id:fixtureId}];
  return [];
}},"@/lib/nstp-metrics":metrics,"@/lib/nstp-reporting-destinations":destinations});
const v2req={headers:{get:k=>({'x-vercel-forwarded-for':'203.0.113.28','user-agent':'Mozilla/5.0','sec-fetch-site':'same-origin'})[k]??null}};
const card={business_id:fixtureId,event:'listing_impression',placement:'directory-card',path:'/businesses'};
test('v2 accepts only valid central listing placements and event types',async()=>{
  assert.ok(v2.centralReportingInput(card));
  for(const body of [{...card,placement:'paid-river-view'}, {...card,event:'booking_click'}, {...card,path:'/owner'}, {...card,path:'/businesses?email=private@example.test'}, {...card,business_id:'not-a-uuid'}])assert.equal(v2.centralReportingInput(body),null);
  v2Calls.length=0;assert.equal(await v2.recordCentralReportingEvent(v2req,'amityarkansas.org',card),false);assert.equal(v2Calls.length,0);
  assert.equal(await v2.recordCentralReportingEvent({headers:{get:()=>null}},'naturalstatetourismproject.org',card),false);
  assert.equal(await v2.recordCentralReportingEvent({headers:{get:k=>k==='sec-fetch-site'?'cross-site':v2req.headers.get(k)}},'naturalstatetourismproject.org',card),false);
});
test('v2 snapshots server-verified identity, placement, type and category without raw visitor data',async()=>{
  v2Calls.length=0;
  assert.equal(await v2.recordCentralReportingEvent(v2req,'naturalstatetourismproject.org',{...card,placement_type:'paid',category:'forged'}),true);
  const posted=v2Calls.find(c=>c.table==='nstp_reporting_events');assert.ok(posted);
  const row=posted.body[0];assert.equal(row.identity_id,canonicalId);assert.equal(row.placement_id,placementId);assert.equal(row.placement_type,'editorial');assert.equal(row.category,'Lodging');assert.equal(row.event_type,'listing_impression');
  assert.match(row.visitor_bucket,/^[a-f0-9]{64}$/);assert.ok(!JSON.stringify(row).includes('203.0.113.28'));assert.ok(!JSON.stringify(row).includes('Mozilla'));
  assert.equal(posted.params.on_conflict,'placement_id,event_type,visitor_bucket');
});
test('legacy redirect performs navigation without writing interaction counts',async()=>{
 let metricsCalled=false;let reads=0;
 const route=load('src/app/api/directory/out/[id]/route.ts',{'@/lib/nstp-directory':{...directory,db:async()=>{reads++;return [{id:fixtureId,website:'https://example.org/'}]}},'@/lib/nstp-metrics':{recordBusinessInteraction:async()=>{metricsCalled=true}}});
 const response=await route.GET({url:'https://naturalstatetourismproject.org/api/directory/out/'+fixtureId},{params:Promise.resolve({id:fixtureId})});
 assert.equal(response.status,302);assert.equal(response.headers.get('location'),'https://example.org/');assert.equal(reads,1);assert.equal(metricsCalled,false);
});
test('report month uses complete Central calendar months, not UTC rollovers',()=>{
 assert.equal(monthly.lastCompletedMonth(new Date('2027-01-01T05:59:59Z')),'2026-11-01');
 assert.equal(monthly.lastCompletedMonth(new Date('2027-01-01T06:00:00Z')),'2026-12-01');
 assert.equal(monthly.lastCompletedMonth(new Date('2027-07-01T04:59:59Z')),'2027-05-01');
 assert.equal(monthly.lastCompletedMonth(new Date('2027-07-01T05:00:00Z')),'2027-06-01');
});

test('registered sponsored placements stay distinct and reject forged destination or page',()=>{
 const s={event:'website_click',placement:'river_view_home_ad',path:'/',href:'https://www.riverviewcabins-canoes.com/'};
 assert.ok(v2.sponsorReportingInput('hotspringsarkansas.org',s));
 for(const body of [{...s,href:'https://evil.example/'},{...s,path:'/unregistered'}, {...s,business_id:fixtureId}])assert.equal(v2.sponsorReportingInput('hotspringsarkansas.org',body),null);
 assert.equal(v2.sponsorReportingInput('naturalstatetourismproject.org',s),null);
 assert.ok(v2.sponsorReportingInput('mountidaarkansas.org',{event:'spotlight_view',placement:'river_view_spotlight',path:'/river-view-cabins'}));
 assert.equal(v2.sponsorReportingInput('hotspringsarkansas.org',{event:'spotlight_view',placement:'river_view_spotlight',path:'/river-view-cabins'}),null);
});
test('city reporting requires exact registered path, active identity and validated website/phone',async()=>{
 const calls=[];let ambiguous=false,registered=true;
 const local=load('src/lib/nstp-reporting-tracking.ts',{'@/lib/nstp-directory':{...directory,db:async(table,method,params,body)=>{
  calls.push({table,method,params,body});
  if(table==='nstp_businesses')return Array.from({length:ambiguous?2:1},()=>({id:fixtureId,name:'Fixture Inn',website:'https://example.org/',phone:'202-555-0101'}));
  if(table==='nstp_reporting_placements')return registered?[{id:placementId,identity_id:canonicalId,business_id:fixtureId,site:'glenwoodarkansas.org',page_path:'/local-business',placement_key:'city-listed-card',placement_type:'unverified',paid_verified:false,category:'Lodging'}]:[];
  return [];
 }},'@/lib/nstp-metrics':metrics,'@/lib/nstp-reporting-destinations':destinations});
 const body={business_name:'Fixture Inn',event:'listing_impression',placement:'city-listed-card',path:'/local-business'};
 assert.equal(await local.recordCityListingEvent(v2req,'glenwoodarkansas.org',body),true);
 assert.equal(await local.recordCityListingEvent(v2req,'glenwoodarkansas.org',{...body,event:'website_click',href:'https://evil.example/'}),false);
 assert.equal(await local.recordCityListingEvent(v2req,'glenwoodarkansas.org',{...body,event:'phone_click',href:'tel:2025550101'}),true);
 assert.equal(await local.recordCityListingEvent(v2req,'glenwoodarkansas.org',{...body,event:'phone_click',href:'tel:2025550102'}),false);
 assert.equal(local.cityListingInput('glenwoodarkansas.org',{...body,path:'/local-business?email=private@example.org'}),null);
 ambiguous=true;assert.equal(await local.recordCityListingEvent(v2req,'glenwoodarkansas.org',body),false);
 ambiguous=false;registered=false;assert.equal(await local.recordCityListingEvent(v2req,'glenwoodarkansas.org',{...body,path:'/not-registered'}),false);
 assert.equal(calls.filter(c=>c.table==='nstp_reporting_events').length,2);
});

test("exact action registry preserves identity-bearing query values and placement boundaries",()=>{
 const rows=require("../src/lib/nstp-reporting-destinations.json");
 assert.equal(rows.length,67);
 for(const [site,path,placement,name,event,href] of rows){
  assert.equal(destinations.observedAction(site,path,placement,name,href),event);
  assert.equal(destinations.observedAction(site,path,placement,name+" B",href),null);
  assert.equal(destinations.observedAction(site,path+"/forged",placement,name,href),null);
  assert.equal(destinations.observedAction(site,path,placement,name,href+(href.includes("?")?"&":"?")+"unexpected=1"),null);
 }
 const [site,path,placement,name,event,href]=rows.find(r=>r[4]==="booking_click");
 assert.equal(event,"booking_click");
 assert.equal(destinations.observedAction(site,path,placement,name,href.replace("serviceId=10","serviceId=11")),null);
 assert.equal(destinations.observedAction(site,path,"city-listed-card",name,href),null);
 assert.equal(destinations.websiteDestination("https://www.google.com/maps/search/?api=1&query=A"),null);
 assert.equal(destinations.websiteDestination("https://www.facebook.com/profile.php?id=123"),null);
 assert.notEqual(destinations.websiteDestination("https://example.org/?id=A"),destinations.websiteDestination("https://example.org/?id=B"));
 assert.equal(destinations.websiteDestination("https://www.example.org/?utm_source=guide"),destinations.websiteDestination("https://example.org/"));
});
test("city endpoint chooses action category server-side, validates exact active placement, and stores no href",async()=>{
 const calls=[];
 let enabled=true;
 const business={id:fixtureId,name:"Spa City Aesthetics",website:"https://spacityaesthetics.com/",phone:"501-443-3883"};
 const local=load("src/lib/nstp-reporting-tracking.ts",{"@/lib/nstp-directory":{...directory,db:async(table,method,params,body)=>{
  calls.push({table,method,params,body});
  if(table==="nstp_businesses")return [business];
  if(table==="nstp_reporting_placements")return enabled?[{id:placementId,identity_id:canonicalId,business_id:fixtureId,site:"hotspringsarkansas.org",page_path:"/spa-city-aesthetics-hot-springs",placement_key:"city-business-detail",placement_type:"unverified",paid_verified:false,category:"Spa"}]:[];
  return [];
 }},"@/lib/nstp-metrics":metrics,"@/lib/nstp-reporting-destinations":destinations});
 const body={business_name:business.name,event:"website_click",placement:"city-business-detail",path:"/spa-city-aesthetics-hot-springs",href:"https://booking.mangomint.com/spacityaesthetics?serviceId=10"};
 assert.equal(await local.recordReportingEvent(v2req,"hotspringsarkansas.org",body),true);
 const row=calls.find(c=>c.table==="nstp_reporting_events").body[0];
 assert.equal(row.event_type,"booking_click");assert.equal(row.paid_verified,false);assert.ok(!JSON.stringify(row).includes("mangomint"));
 assert.equal(await local.recordReportingEvent(v2req,"hotspringsarkansas.org",{...body,href:body.href.replace("10","11")}),false);
 assert.equal(await local.recordReportingEvent(v2req,"hotspringsarkansas.org",{...body,event:"booking_click"}),false);
 enabled=false;assert.equal(await local.recordReportingEvent(v2req,"hotspringsarkansas.org",body),false);
 assert.equal(calls.filter(c=>c.table==="nstp_reporting_events").length,1);
});
