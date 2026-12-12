import { attemptFirstMailTest, getAutomationControl } from "@/lib/nstp-automation";
import { NextRequest, NextResponse } from "next/server";
import { Business, db, rpc, UUID } from "@/lib/nstp-directory";
import { researchBusiness, sendClaimInvitations } from "@/lib/nstp-workflows";
import { finalizePreviousMonth, sendMonthlyReports } from "@/lib/nstp-monthly";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function authorizedCron(req: NextRequest) {
  const configured = process.env.CRON_SECRET;
  if (configured && req.headers.get("authorization") === "Bearer " + configured) return true;
  const timestamp = req.headers.get("x-nstp-cron-ts") || "";
  const signature = req.headers.get("x-nstp-cron-signature") || "";
  if (!/^[0-9]{10,11}$/.test(timestamp) || !/^[0-9a-f]{64}$/.test(signature) ||
      Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  try {
    return await rpc<boolean>("nstp_verify_cron_signature",
      { p_timestamp: timestamp, p_signature: signature });
  } catch { return false; }
}

// Failed websites must not monopolize the daily research batch. Keep
// a bounded retry list in the existing automation control record; do not
// mark failed websites as researched or change eligibility/send safeguards.
type ResearchFailure = { id: string; at: string; code: string };
const failureBackoffMs = 7 * 24 * 60 * 60 * 1000;
function recentResearchFailures(previous: unknown, now: number): ResearchFailure[] {
  if (!Array.isArray(previous)) return [];
  return previous.filter((value): value is ResearchFailure => {
    if (!value || typeof value !== "object" || typeof value.id !== "string" ||
        !UUID.test(value.id) || typeof value.at !== "string" ||
        typeof value.code !== "string") return false;
    const at = Date.parse(value.at);
    return Number.isFinite(at) && at <= now && now - at < failureBackoffMs;
  }).slice(-100);
}
function errorCode(error: unknown): string {
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
  if (/^(ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|ERR_TLS_[A-Z_]+|CERT_[A-Z_]+)$/.test(code)) return code;
  const message = error instanceof Error ? error.message : "";
  if (/Unsafe website URL|Private or unavailable host|Blocked unsafe website address/.test(message)) return "unsafe_or_unavailable_host";
  if (/Website timed out/.test(message)) return "website_timeout";
  if (/Response exceeds limit/.test(message)) return "response_limit";
  if (/No readable website pages/.test(message)) return "no_readable_pages";
  const database = message.match(/Directory (?:database returned|reservation failed:) (\d{3})/);
  if (database) return "database_" + database[1];
  if (/Email sender not ready/.test(message)) return "sender_not_ready";
  return "unexpected_error";
}

export async function GET(req: NextRequest) {
  if (!(await authorizedCron(req)))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const status = { researched: 0, discovered: 0, autoQueued: 0, sent: 0, failed: 0, errors: 0,
    reportsQueued: 0, reportsSent: 0, testStatus: "pending", testMessage: "", automationEnabled: false,
    researchFailures: [] as ResearchFailure[], researchDeferred: 0, stageErrors: [] as string[] };
  let control = await getAutomationControl();
  const check = await attemptFirstMailTest();
  status.testStatus = check.status;
  status.testMessage = check.message;
  status.automationEnabled = control.outreach_requested;
  const now = Date.now();
  status.researchFailures = recentResearchFailures(control.last_cron_result?.researchFailures, now);
  status.researchDeferred = status.researchFailures.length;
  if (control.research_enabled) {
    const olderThan = new Date(Date.now() - 30 * 86400000).toISOString();
    try {
      const businesses = await db<Business[]>("nstp_businesses", "GET", {
        select: "id,name,city,website", website: "not.is.null", status: "eq.active",
        or: "(last_researched_at.is.null,last_researched_at.lt." + olderThan + ")",
        order: "last_researched_at.asc.nullsfirst,id.asc", limit: "5",
        ...(status.researchFailures.length ? { id: "not.in.(" + status.researchFailures.map(f => f.id).join(",") + ")" } : {})
      });
      const results = await Promise.allSettled(businesses.map(b => researchBusiness(b.id)));
      for (let i = 0; i < results.length; i++) {
        const result = results[i];
        if (result.status === "fulfilled") {
          status.researched++; status.discovered += result.value.added;
          status.autoQueued += result.value.queued;
        } else {
          status.errors++;
          status.researchFailures.push({ id: businesses[i].id, at: new Date().toISOString(), code: errorCode(result.reason) });
        }
      }
      status.researchFailures = status.researchFailures.slice(-100);
    } catch (error) { status.errors++; status.stageErrors.push("research:" + errorCode(error)); }
  }
  control = await getAutomationControl();
  if (control.outreach_requested && control.mail_test_status === "delivered") {
    try {
      const result = await sendClaimInvitations(5);
      status.sent = result.sent; status.failed = result.failed; status.errors += result.failed;
    } catch (error) { status.errors++; status.stageErrors.push("outreach:" + errorCode(error)); }
  }
  if (process.env.NSTP_MONTHLY_REPORTS_ENABLED === "true") {
    // Create last month's snapshots on the first three UTC days.
    if (new Date().getUTCDate() <= 3) {
      try {
        const snapshot = await finalizePreviousMonth();
        status.reportsQueued = snapshot.report_emails_queued;
      } catch (error) { status.errors++; status.stageErrors.push("monthly_snapshot:" + errorCode(error)); }
    }
    try {
      const monthly = await sendMonthlyReports(5);
      status.reportsSent = monthly.sent;
      status.errors += monthly.failed;
    } catch (error) { status.errors++; status.stageErrors.push("monthly_send:" + errorCode(error)); }
  }
  try {
    await db("nstp_automation_control", "PATCH", { id: "eq.1" }, {
      last_cron_at: new Date().toISOString(), last_cron_result: status,
      updated_at: new Date().toISOString()
    });
  } catch { status.errors++; }
  return NextResponse.json({ status }, { headers: { "Cache-Control": "no-store" } });
}
