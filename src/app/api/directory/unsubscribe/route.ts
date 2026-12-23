import { NextRequest, NextResponse } from "next/server";
import { unsubscribeContact } from "@/lib/nstp-unsubscribe";
export const runtime = "nodejs";
export async function GET(req: NextRequest) {
  const url = new URL("/unsubscribe",req.url);
  for(const name of ["c","s"]) url.searchParams.set(name,req.nextUrl.searchParams.get(name)||"");
  return NextResponse.redirect(url,303);
}
export async function POST(req: NextRequest) {
  try {
    const type=req.headers.get("content-type")||"";
    let body: {contactId?:string;signature?:string};
    if(type.includes("application/x-www-form-urlencoded")||type.includes("multipart/form-data")){
      const form=await req.formData();
      if(form.get("List-Unsubscribe")!=="One-Click")return NextResponse.json({error:"Invalid unsubscribe request."},{status:400});
      body={contactId:req.nextUrl.searchParams.get("c")||"",signature:req.nextUrl.searchParams.get("s")||""};
    } else body=await req.json();
    const { status, message } = await unsubscribeContact(String(body.contactId || ""), String(body.signature || ""));
    return NextResponse.json(status === 200 ? { message } : { error: message }, { status });
  } catch {
    return NextResponse.json({ error: "Unable to process your unsubscribe request." }, { status: 503 });
  }
}
