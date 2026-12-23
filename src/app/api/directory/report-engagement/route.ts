import { NextRequest, NextResponse } from "next/server";
import { recordReportAttribution } from "@/lib/nstp-reporting-attribution";
import { ORIGIN } from "@/lib/nstp-directory";
export const runtime="nodejs";
export async function POST(req:NextRequest){
 if(req.headers.get("origin")!==ORIGIN&&req.headers.get("origin")!==req.nextUrl.origin)return new NextResponse(null,{status:403});
 const body=await req.json().catch(()=>null);
 if(!body||!["listing_engaged","advertising_engaged"].includes(body.action))return new NextResponse(null,{status:400});
 try{await recordReportAttribution(body.campaign,body.action);return new NextResponse(null,{status:204});}
 catch{return new NextResponse(null,{status:503});}
}
