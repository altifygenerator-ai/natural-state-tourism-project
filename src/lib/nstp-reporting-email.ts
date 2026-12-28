import { escapeHtml, ORIGIN } from "@/lib/nstp-directory";
import { comparePeriods, outbound, type Summary } from "@/lib/nstp-reporting-summary";
export function performancePreview(input:{name:string;month:string;summary:Summary;previous:Summary|null;paid:boolean;listingId:string|null;postal:string|null;delivery?:{unsubscribeUrl:string;campaign?:string}}) {
 const {name,month,summary:s,previous,paid,listingId,postal}=input;
 const period=new Date(month+"T12:00:00Z").toLocaleDateString("en-US",{month:"long",year:"numeric",timeZone:"UTC"});
 const subject="Your Natural State "+(paid?"advertiser":"listing")+" report: "+period;
 const intro=paid?"Thank you for supporting our Arkansas tourism guides. Here is a look at your featured placements and other tracked listings.":"Thank you for being part of our Arkansas tourism guides. Here is a look at the activity recorded for your business last month.";
 const metrics:[string,number][]=[
 ["Listing impressions",s.totals.listing_impressions],["Website clicks",s.totals.website_clicks],["Phone-link clicks",s.totals.phone_clicks],
 ["Email-link clicks",s.totals.email_clicks],["Directions clicks",s.totals.directions_clicks],["Booking-link clicks",s.totals.booking_clicks],
 ["Social-link clicks",s.totals.social_clicks],["Business profile views",s.totals.profile_views],["Spotlight views",s.totals.spotlight_views]];
 const rows=metrics.filter(([label,n])=>n>0||(s.coverage==="verified"&&["Listing impressions","Website clicks"].includes(label)));
 const display=rows.length?rows.map(([label,n])=>label+": "+n.toLocaleString("en-US")):["No reliable measured activity available for this period."];
 const limits=s.coverage==="verified"?"Counts cover verified instrumented placements, not every visit to the network.":"Tracking is incomplete or not yet verified for this period. Missing counts are unavailable, not zero; recorded activity is shown where available.";
 const change=comparePeriods(s,previous,"listing_impressions");
 const trend=change?("Listing impressions compared with the previous month: "+(change.change>=0?"+":"")+change.change+(change.percent===null?"":" ("+(change.percent>=0?"+":"")+change.percent+"%)")):null;
 const featured=paid?["Verified featured placements: "+(s.featured.listing_impressions||s.coverage==="verified"?s.featured.listing_impressions:"unavailable")+" recorded impressions, "+(outbound(s.featured)||s.coverage==="verified"?outbound(s.featured):"unavailable")+" outbound clicks.","Editorial listings: "+(s.editorial.listing_impressions||s.coverage==="verified"?s.editorial.listing_impressions:"unavailable")+" recorded impressions, "+(outbound(s.editorial)||s.coverage==="verified"?outbound(s.editorial):"unavailable")+" outbound clicks."]: [];
 const allocation=s.sites.map(site=>site.site+": "+(site.totals.listing_impressions||s.coverage==="verified"?site.totals.listing_impressions:"unavailable")+" recorded impressions, "+(site.outbound||s.coverage==="verified"?site.outbound:"unavailable")+" outbound clicks.");
 const advice="Clicks are recorded interactions, not confirmed calls, reservations, customers or sales. Listing impressions are not Google Search impressions.";
 const promo=paid?null:"Want more visibility? We offer optional featured placements on our local guides. Your basic listing stays free.";
 const query=input.delivery?.campaign?"?report="+encodeURIComponent(input.delivery.campaign):"";
 const listing=listingId?ORIGIN+"/businesses/"+encodeURIComponent(listingId)+query:null;
 const advertising=ORIGIN+"/advertising"+query;
 if(input.delivery&&(!postal||!input.delivery.unsubscribeUrl.startsWith(ORIGIN+"/api/directory/unsubscribe?")))throw Error("Verified postal address and unsubscribe required");
 const footer=input.delivery
  ? "Natural State Tourism Project • "+postal+" • "+(paid?"Your advertiser performance report.":"Includes optional paid advertising information.")+" • Opt out of future promotional and analytics emails."
  : "PREVIEW ONLY • "+(postal||"[Verified business postal address required]")+" • Email preferences and unsubscribe link will be required before delivery.";
 const paragraphs=[intro,...(paid?featured:[]),limits,...(trend?[trend]:[]),advice,...(promo?[promo]:[])];
 const html='<div style="background:#f6f1e6;padding:20px 10px;font-family:Arial,sans-serif;color:#203b2a"><div style="max-width:560px;margin:auto;background:white;border:1px solid #e7e0d2"><header style="background:#183527;color:white;padding:24px;text-align:center"><img src="'+ORIGIN+'/images/logo.png" width="54" height="54" alt="Natural State Tourism Project"><p>NATURAL STATE TOURISM PROJECT</p></header><div style="padding:24px;line-height:1.6"><h1 style="font-size:23px">'+escapeHtml(period+" business performance")+'</h1><p>Hi, '+escapeHtml(name)+' team,</p><p>'+escapeHtml(intro)+'</p><table style="width:100%;border-collapse:collapse">'+display.map(x=>'<tr><td style="border-bottom:1px solid #e7e0d2;padding:9px">'+escapeHtml(x)+'</td></tr>').join("")+'</table>'+allocation.concat(paragraphs.slice(1)).map(x=>'<p>'+escapeHtml(x)+'</p>').join("")+(listing?'<p><a href="'+escapeHtml(listing)+'" style="color:#416044">View your listing</a></p>':"")+(promo?'<p><a href="'+escapeHtml(advertising)+'" style="color:#416044">Explore advertising options</a></p>':"")+'</div><footer style="background:#f7f4ed;padding:20px;color:#596458;font-size:12px">'+escapeHtml(footer)+(input.delivery?'<p style="margin:12px 0 0"><a href="'+escapeHtml(input.delivery.unsubscribeUrl)+'" style="display:inline-block;background:#fff;color:#203b2a;border:1px solid #667366;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:600">Unsubscribe from promotional and analytics emails</a></p>':"")+'</footer></div></div>';
 const text=[subject,"Hi, "+name+" team,",intro,...display,...allocation,...paragraphs.slice(1),...(listing?[listing]:[]),...(promo?[advertising]:[]),footer,...(input.delivery?[input.delivery.unsubscribeUrl]:[])].join("\n\n");
 return {subject,html,text,previewOnly:!input.delivery};
}
