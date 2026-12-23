import { NextRequest, NextResponse } from "next/server";
import { Business, UUID, db, safePublicUrl } from "@/lib/nstp-directory";
export const runtime = "nodejs";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.redirect(new URL("/businesses", req.url), 302);
  try {
    const rows = await db<Business[]>("nstp_businesses", "GET", { id: "eq." + id,
      status: "eq.active", select: "id,website", limit: "1" });
    const website = rows[0]?.website;
    if (!website || !safePublicUrl(website)) return NextResponse.redirect(new URL("/businesses", req.url), 302);
    // Redirects may be followed by scanners. Count only explicit client gestures
    // at the reporting event endpoint, not a GET on this redirect.
    return NextResponse.redirect(website, 302);
  } catch {
    return NextResponse.redirect(new URL("/businesses", req.url), 302);
  }
}
