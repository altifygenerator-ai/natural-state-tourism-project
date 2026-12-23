import { isIP } from "node:net";
import type { NextRequest } from "next/server";
import { db, rpc, UUID } from "@/lib/nstp-directory";
import { visitorBucket, canonicalWebsite, matchOfficialBusiness } from "@/lib/nstp-metrics";
import { observedAction, websiteDestination } from "@/lib/nstp-reporting-destinations";

const central = "naturalstatetourismproject.org";
const allowed: Record<string, readonly string[]> = {
  "directory-card": ["listing_impression", "website_click"],
  "business-profile": ["profile_view", "website_click", "phone_click"],
};
export type ReportingInput = { business_id?: unknown; event?: unknown; path?: unknown; placement?: unknown; href?: unknown; business_name?: unknown };
type Placement = { id: string; identity_id: string; business_id: string; site: string; page_path: string; placement_key: string; placement_type: "editorial"|"paid"|"unverified"; paid_verified?: boolean; category: string };

export function centralReportingInput(body: ReportingInput) {
  if (typeof body.business_id !== "string" || !UUID.test(body.business_id) ||
      typeof body.event !== "string" || typeof body.placement !== "string" ||
      !Object.hasOwn(allowed, body.placement) || !allowed[body.placement].includes(body.event)) return null;
  const expected = body.placement === "directory-card" ? "/businesses" : "/businesses/" + body.business_id;
  if (typeof body.path !== "string" || body.path !== expected) return null;
  return { businessId: body.business_id, event: body.event, placement: body.placement, path: expected };
}

export async function recordCentralReportingEvent(req: NextRequest, site: string, body: ReportingInput) {
  const valid = centralReportingInput(body);
  if (site !== central || !valid) return false;
  // Do not create random buckets on requests missing trusted network metadata.
  const ip = (req.headers.get("x-vercel-forwarded-for") || req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  if (!isIP(ip)) return false;
  const fetchSite=req.headers.get("sec-fetch-site");
  if(fetchSite && !["same-origin","same-site"].includes(fetchSite))return false;
  const params = {
    business_id: "eq." + valid.businessId, site: "eq." + site,
    page_path: "eq." + valid.path, placement_key: "eq." + valid.placement, active: "eq.true",
    select: "id,identity_id,business_id,site,page_path,placement_key,placement_type,paid_verified,category", limit: "2"
  };
  let placements=await db<Placement[]>("nstp_reporting_placements","GET",params);
  if(!placements.length){
    if(!await rpc<boolean>("nstp_ensure_central_reporting_placement",{p_business_id:valid.businessId}))return false;
    placements=await db<Placement[]>("nstp_reporting_placements","GET",params);
  }
  if (placements.length !== 1) return false;
  const active = await db<{id:string}[]>("nstp_businesses", "GET", { id: "eq."+valid.businessId, status: "eq.active",select:"id",limit:"1" });
  if (active.length !== 1) return false;
  const p = placements[0];
  await db("nstp_reporting_events", "POST", { on_conflict: "placement_id,event_type,visitor_bucket" }, [{
    identity_id: p.identity_id, placement_id: p.id, business_id: p.business_id, site: p.site,
    page_path: p.page_path, placement_key: p.placement_key, placement_type: p.placement_type, paid_verified: p.paid_verified===true, category: p.category,
    event_type: valid.event, visitor_bucket: visitorBucket(req, "reporting:" + p.id + ':' + valid.event)
  }], "resolution=ignore-duplicates,return=minimal");
  return true;
}

const sponsorSites=new Set(["hotspringsarkansas.org","glenwoodarkansas.org","mountidaarkansas.org","murfreesboroarkansas.org","amityarkansas.org"]);
export function sponsorReportingInput(site:string,body:ReportingInput){
 if(!sponsorSites.has(site)||body.business_id!==undefined)return null;
 if(body.placement==="river_view_home_ad"&&body.path==="/"&&["listing_impression","website_click"].includes(String(body.event))){
  if(body.event==="website_click"&&(typeof body.href!=="string"||canonicalWebsite(body.href)!=="riverviewcabins-canoes.com"))return null;
  return {path:"/",placement:"river_view_home_ad",event:String(body.event)};
 }
 if(["glenwoodarkansas.org","mountidaarkansas.org"].includes(site)&&body.placement==="river_view_spotlight"&&body.path==="/river-view-cabins"&&body.event==="spotlight_view")return {path:body.path,placement:body.placement,event:String(body.event)};
 return null;
}
export async function recordSponsorReportingEvent(req:NextRequest,site:string,body:ReportingInput){
 const valid=sponsorReportingInput(site,body);if(!valid)return false;
 const ip=(req.headers.get("x-vercel-forwarded-for")||req.headers.get("x-forwarded-for")||"").split(",")[0].trim();if(!isIP(ip))return false;
 const rows=await db<Placement[]>("nstp_reporting_placements","GET",{business_id:"is.null",site:"eq."+site,page_path:"eq."+valid.path,placement_key:"eq."+valid.placement,active:"eq.true",select:"id,identity_id,business_id,site,page_path,placement_key,placement_type,paid_verified,category",limit:"2"});
 if(rows.length!==1)return false;
 const p=rows[0];await db("nstp_reporting_events","POST",{on_conflict:"placement_id,event_type,visitor_bucket"},[{
  identity_id:p.identity_id,placement_id:p.id,business_id:null,site:p.site,page_path:p.page_path,placement_key:p.placement_key,
  placement_type:p.placement_type,paid_verified:p.paid_verified===true,category:p.category,event_type:valid.event,visitor_bucket:visitorBucket(req,"reporting:"+p.id+":"+valid.event)
 }],"resolution=ignore-duplicates,return=minimal");return true;
}
export async function recordReportingEvent(req:NextRequest,site:string,body:ReportingInput){
 return site===central?recordCentralReportingEvent(req,site,body):["city-listed-card","city-business-detail"].includes(String(body.placement))?recordCityListingEvent(req,site,body):recordSponsorReportingEvent(req,site,body);
}

type CityBusiness={id:string;name:string;website:string|null;phone:string|null};
export function cityListingInput(site:string,body:ReportingInput){
 if(!sponsorSites.has(site)||!["city-listed-card","city-business-detail"].includes(String(body.placement))||body.business_id!==undefined||typeof body.path!=="string"||
 !/^\/[a-zA-Z0-9/_-]*$/.test(body.path)||body.path.length>200||!['listing_impression','website_click','phone_click'].includes(String(body.event)))return null;
 const name=typeof body.business_name==="string"?body.business_name.trim():"";
 if(name.length>160||(!name&&body.event!=="website_click"))return null;
 const href=typeof body.href==="string"?body.href:"";
 if(href.length>2048)return null;
 if(body.placement==="city-business-detail"&&(!name||body.event!=="website_click"))return null;
 return {name,href,path:body.path,event:String(body.event),placement:String(body.placement)};
}
export async function recordCityListingEvent(req:NextRequest,site:string,body:ReportingInput){
 const v=cityListingInput(site,body);if(!v)return false;
 const ip=(req.headers.get("x-vercel-forwarded-for")||req.headers.get("x-forwarded-for")||"").split(",")[0].trim();if(!isIP(ip))return false;
 const match=v.name?null:await matchOfficialBusiness(site,v.href);if(!v.name&&!match)return false;
 const businesses=await db<CityBusiness[]>("nstp_businesses","GET",{source_site:"eq."+site,status:"eq.active",...(v.name?{name:"eq."+v.name}:{id:"eq."+match!.id}),select:"id,name,website,phone",limit:"2"});
 if(businesses.length!==1)return false;
 const b=businesses[0];
 let event=v.event;
 if(v.event==="website_click"){
  const action=observedAction(site,v.path,v.placement,b.name,v.href);
  if(action&&v.name) event=action;
  else if(v.placement!=="city-listed-card"||!b.website||!websiteDestination(v.href)||websiteDestination(v.href)!==websiteDestination(b.website))return false;
 }
 if(v.event==="phone_click"&&(!b.phone||!v.href.startsWith("tel:")||v.href.slice(4).replace(/\D/g,'').slice(-10)!==b.phone.replace(/\D/g,'').slice(-10)||b.phone.replace(/\D/g,'').length<10))return false;
 const rows=await db<Placement[]>("nstp_reporting_placements","GET",{business_id:"eq."+b.id,site:"eq."+site,page_path:"eq."+v.path,placement_key:"eq."+v.placement,active:"eq.true",select:"id,identity_id,business_id,site,page_path,placement_key,placement_type,paid_verified,category",limit:"2"});
 if(rows.length!==1)return false;
 const p=rows[0];await db("nstp_reporting_events","POST",{on_conflict:"placement_id,event_type,visitor_bucket"},[{
 identity_id:p.identity_id,placement_id:p.id,business_id:p.business_id,site:p.site,page_path:p.page_path,placement_key:p.placement_key,
 placement_type:p.placement_type,paid_verified:p.paid_verified===true,category:p.category,event_type:event,visitor_bucket:visitorBucket(req,"reporting:"+p.id+":"+event)
 }],"resolution=ignore-duplicates,return=minimal");return true;
}
