import { db, validReportCampaign } from "@/lib/nstp-directory";
export type ReportAction="listing_engaged"|"advertising_engaged"|"inquiry_submitted";
export async function recordReportAttribution(campaign:unknown,action:ReportAction) {
 if(typeof campaign!=="string"||campaign.length>150)return false;
 const [id,signature,...extra]=campaign.split(".");
 if(extra.length||!id||!signature||!validReportCampaign(id,signature))return false;
 const delivery=await db<{id:string}[]>("nstp_reporting_deliveries","GET",{id:"eq."+id,status:"eq.accepted",select:"id",limit:"1"});
 if(!delivery.length)return false;
 await db("nstp_reporting_attribution","POST",{on_conflict:"delivery_id,action"},[{delivery_id:id,action}],"resolution=ignore-duplicates,return=minimal");
 return true;
}
