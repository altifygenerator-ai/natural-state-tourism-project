// V2 only. Never mix with nstp_business_interactions or infer impressions.
export const METRICS = ["listing_impressions","profile_views","website_clicks","phone_clicks","email_clicks","directions_clicks","booking_clicks","social_clicks","spotlight_views"] as const;
export type Metric = typeof METRICS[number];
export type Counts = Record<Metric,number>;
export type ReportingRow = Counts & {
 month:string;identity_id:string;placement_id:string;site:string;page_path:string;placement_key:string;
 placement_type:"editorial"|"paid"|"unverified";paid_verified:boolean;category:string;
 coverage:"verified"|"partial"|"unverified";
};
export type Summary = {
 totals:Counts; outbound:number; interactionsPer100Impressions:number|null;
 coverage:"verified"|"partial"|"unavailable"; placements:number;
 sites:{site:string;totals:Counts;outbound:number}[];
 featured:Counts; editorial:Counts; unverified:Counts;
};
export function emptyCounts():Counts {
 return Object.fromEntries(METRICS.map(key=>[key,0])) as Counts;
}
function sum(rows:ReportingRow[]):Counts {
 const counts=emptyCounts();
 for(const row of rows) for(const key of METRICS) {
  const n=Number(row[key]);
  if(!Number.isSafeInteger(n)||n<0) throw new Error("Invalid reporting count");
  counts[key]+=n;
  if(!Number.isSafeInteger(counts[key])) throw new Error("Reporting count overflow");
 }
 return counts;
}
export function outbound(c:Counts) {
 return c.website_clicks+c.phone_clicks+c.email_clicks+c.directions_clicks+c.booking_clicks+c.social_clicks;
}
export function summarize(rows:ReportingRow[]):Summary {
 const totals=sum(rows), interactions=outbound(totals);
 const coverage=rows.length===0?"unavailable":rows.every(r=>r.coverage==="verified")?"verified":
  rows.some(r=>r.coverage==="verified"||r.coverage==="partial")?"partial":"unavailable";
 return {
  totals,outbound:interactions,coverage,placements:new Set(rows.map(r=>r.placement_id)).size,
  interactionsPer100Impressions:coverage==="verified"&&totals.listing_impressions>0?Math.round(interactions/totals.listing_impressions*1000)/10:null,
  sites:[...new Set(rows.map(r=>r.site))].sort().map(site=>{
   const totals=sum(rows.filter(r=>r.site===site));return {site,totals,outbound:outbound(totals)};
  }),
  featured:sum(rows.filter(r=>r.placement_type==="paid"&&r.paid_verified)),
  editorial:sum(rows.filter(r=>r.placement_type==="editorial")),
  unverified:sum(rows.filter(r=>r.placement_type==="unverified"||(r.placement_type==="paid"&&!r.paid_verified))),
 };
}
export function comparePeriods(current:Summary,previous:Summary|null,metric:Metric) {
 if(!previous||current.coverage!=="verified"||previous.coverage!=="verified") return null;
 const change=current.totals[metric]-previous.totals[metric];
 return {change,percent:previous.totals[metric]>0?Math.round(change/previous.totals[metric]*1000)/10:null};
}
const median=(a:number[])=>{const b=[...a].sort((x,y)=>x-y),m=Math.floor(b.length/2);return b.length%2?b[m]:(b[m-1]+b[m])/2;};
export const COMPARISON_METHOD="Same complete month, site, exact guide page, placement format and category; verified tracking and verified paid placements only. Median per distinct business. Minimum 5 paid and 10 standard, at least 20 impressions per business and 30 outbound interactions in each group. Observational, not causal; no network-wide extrapolation.";
export function comparablePlacements(rows:ReportingRow[]) {
 // Exact stratum, no pooling incomparable sites or formats. Exclude any business
 // occupying both paid and editorial positions in a stratum to avoid self-comparison.
 const strata=new Map<string,ReportingRow[]>();
 for(const r of rows) {
  if(r.coverage!=="verified"||!(r.placement_type==="editorial"||(r.placement_type==="paid"&&r.paid_verified))) continue;
  const key=JSON.stringify([r.month,r.site,r.page_path,r.placement_key,r.category]);
  const a=strata.get(key)||[];a.push(r);strata.set(key,a);
 }
 const result:{stratum:string;paidBusinesses:number;standardBusinesses:number;paidMedianImpressions:number;standardMedianImpressions:number;impressionDifferencePercent:number;paidMedianClicks:number;standardMedianClicks:number;interactionDifferencePercent:number|null}[]=[];
 for(const [stratum,group] of strata) {
  const paid=group.filter(r=>r.placement_type==="paid"), standard=group.filter(r=>r.placement_type==="editorial");
  const overlap=new Set(paid.map(r=>r.identity_id).filter(id=>standard.some(r=>r.identity_id===id)));
  const perBusiness=(a:ReportingRow[])=>[...new Set(a.map(r=>r.identity_id))].filter(id=>!overlap.has(id)).map(id=>sum(a.filter(r=>r.identity_id===id))).filter(c=>c.listing_impressions>=20);
  const p=perBusiness(paid),s=perBusiness(standard);
  if(p.length<5||s.length<10||p.reduce((n,c)=>n+outbound(c),0)<30||s.reduce((n,c)=>n+outbound(c),0)<30) continue;
  const pi=median(p.map(c=>c.listing_impressions)),si=median(s.map(c=>c.listing_impressions));
  const pc=median(p.map(outbound)),sc=median(s.map(outbound));
  result.push({stratum,paidBusinesses:p.length,standardBusinesses:s.length,paidMedianImpressions:pi,standardMedianImpressions:si,impressionDifferencePercent:Math.round((pi-si)/si*1000)/10,paidMedianClicks:pc,standardMedianClicks:sc,interactionDifferencePercent:sc>0?Math.round((pc-sc)/sc*1000)/10:null});
 }
 return result;
}
