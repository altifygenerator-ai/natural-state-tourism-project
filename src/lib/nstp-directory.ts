import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { lookup } from "node:dns/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import type { NextRequest } from "next/server";

export type Business = {
  id: string; source_site: string; source_key: string; name: string; slug: string;
  city: string; category: string; description: string; phone: string | null;
  address: string | null; website: string | null; image_url: string | null;
  listing_url: string | null; hours: string | null; status: string;
  featured: boolean; placement_type: string; claimed_at: string | null;
};
export type Contact = { id: string; business_id: string; email: string; source_url: string | null; confidence: string; source_kind?: "visible_text" | "mailto"; review_status: string; claim_eligible: boolean; };
export type Claim = { id: string; business_id: string; email: string; status: string; token_hash: string | null; expires_at: string | null; created_at: string; };
export type Change = { id: string; business_id: string; submitted_by: string; payload: Record<string, string>; status: string; submitted_at: string; };
export type Outreach = { id: string; contact_id: string; campaign: string; status: string; attempts: number; sent_at: string | null; provider_id?: string | null; delivery_status?: string; };
export const ORIGIN = "https://www.naturalstatetourismproject.org";
export const NSTP_SENDING_DOMAIN = "naturalstatetourismproject.org";
export const DEFAULT_NSTP_MAIL_FROM = "Natural State Tourism Project <listings@naturalstatetourismproject.org>";
export const DEFAULT_NSTP_REPLY_TO = "naturalstatetourismproject@gmail.com";

// All mail types must use the new verified Natural State domain. Never send
// from an obsolete Hometown Web Services identity by accident.
export function mailFrom(): string {
  const from = (process.env.NSTP_MAIL_FROM || DEFAULT_NSTP_MAIL_FROM).trim();
  if (/[\r\n]/.test(from)) throw new Error("Invalid mail sender");
  const address = from.match(/(?:^|<)\s*([a-z0-9._%+-]+@[a-z0-9.-]+)\s*>?$/i)?.[1]?.toLowerCase();
  if (!address || !emailAddress(address) || address.split("@")[1] !== NSTP_SENDING_DOMAIN) {
    throw new Error("NSTP_MAIL_FROM must use the verified naturalstatetourismproject.org domain");
  }
  return from;
}
export function mailReplyTo(): string {
  const replyTo = (process.env.NSTP_MAIL_REPLY_TO || DEFAULT_NSTP_REPLY_TO).trim();
  if (!emailAddress(replyTo)) throw new Error("Invalid reply-to address");
  return replyTo;
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function configured() { return Boolean(process.env.NSTP_SUPABASE_URL && process.env.NSTP_SUPABASE_SECRET_KEY); }
function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(name + " is not configured");
  return value;
}
export async function db<T>(table: string, method = "GET", params: Record<string, string> = {}, body?: unknown, prefer = "return=representation"): Promise<T> {
  if (!/^nstp_[a-z_]+$/.test(table)) throw new Error("Invalid directory table");
  const key = required("NSTP_SUPABASE_SECRET_KEY");
  const url = new URL(required("NSTP_SUPABASE_URL").replace(/\/$/, "") + "/rest/v1/" + table);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const headers: Record<string, string> = { apikey: key, Prefer: prefer, "Content-Type": "application/json" };
  if (key.startsWith("eyJ")) headers.Authorization = "Bearer " + key;
  const response = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" });
  if (!response.ok) throw new Error("Directory database returned " + response.status);
  const raw = await response.text();
  return (raw ? JSON.parse(raw) : null) as T;
}
export async function rpc<T>(name: string, body: unknown): Promise<T> {
  if (!/^nstp_[a-z_]+$/.test(name)) throw new Error("Invalid RPC");
  const key = required("NSTP_SUPABASE_SECRET_KEY");
  const url = new URL(required("NSTP_SUPABASE_URL").replace(/\/$/, "") + "/rest/v1/rpc/" + name);
  const headers: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
  if (key.startsWith("eyJ")) headers.Authorization = "Bearer " + key;
  const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), cache: "no-store" });
  if (!response.ok) throw new Error("Directory reservation failed: " + response.status);
  return await response.json() as T;
}
export function autoApprovedRoleContact(website: string, email: string, confidence: string): boolean {
  if (confidence !== "high" || !emailAddress(email) || !safePublicUrl(website)) return false;
  const origin = new URL(website);
  const websiteDomain = origin.hostname.toLowerCase().replace(/^www\./, "");
  const [local, domain] = email.toLowerCase().split("@");
  const businessRoles = new Set(["info","contact","hello","office","reservations","reservation","booking","bookings","sales","service","customerservice","frontdesk","reception","manager"]);
  return domain === websiteDomain && businessRoles.has(local);
}
export function isAssetFilenameEmail(value: string): boolean {
  const email = emailAddress(value);
  if (!email) return true;
  const domain = email.split("@")[1];
  return /\.(?:png|jpe?g|gif|webp|avif|svg|ico|css|js|json|woff2?|ttf|otf|mp4|mov|pdf)$/.test(domain) ||
    /^([234]x|retina|image)$/i.test(domain.split(".")[0]);
}

export function autoApprovedBrandedMailto(businessName: string, email: string, sourceKind: string | undefined): boolean {
  if (sourceKind !== "mailto" || !emailAddress(email) || isAssetFilenameEmail(email)) return false;
  // A role/individual mailbox on a third-party mail service is not enough.
  // Only official mailto links with a business-branded local part qualify.
  const normalized = businessName.toLowerCase().replace(/[^a-z0-9]/g, "");
  const local = email.split("@")[0].toLowerCase().split("+")[0].replace(/[^a-z0-9]/g, "");
  return local.length >= 8 && normalized.startsWith(local);
}

export function digest(token: string) { return createHash("sha256").update(token).digest("hex"); }
export function token() { return randomBytes(32).toString("base64url"); }
function mac(scope: string, value: string) {
  return createHmac("sha256", required("NSTP_TOKEN_SECRET")).update(scope + ":" + value).digest("base64url");
}
function safeEqual(a: string, b: string) {
  const x = Buffer.from(a); const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export function requestFingerprint(req: NextRequest): string | null {
  const remote = (req.headers.get("x-vercel-forwarded-for") || req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  if (!remote || remote.length > 80) return null;
  return createHmac("sha256", required("NSTP_TOKEN_SECRET")).update("claim-source:" + remote).digest("hex");
}
const ADMIN_SESSION = "nstp_admin";
const ADMIN_SESSION_HOURS = 8;
function adminSecret() {
  const secret = process.env.NSTP_ADMIN_KEY;
  return secret && secret.length >= 24 ? secret : null;
}
export function adminKeyAllowed(req: NextRequest) {
  const secret = adminSecret();
  const supplied = req.headers.get("x-nstp-admin-key") || "";
  return Boolean(secret && supplied && safeEqual(secret, supplied));
}
export function adminSessionCookie() {
  const secret = adminSecret();
  if (!secret) throw new Error("An admin key of at least 24 characters is required");
  const data = Buffer.from(JSON.stringify({
    exp: Date.now() + ADMIN_SESSION_HOURS * 3600000,
    nonce: randomBytes(12).toString("hex")
  })).toString("base64url");
  const signature = createHmac("sha256", secret).update("admin-session:" + data).digest("base64url");
  return data + "." + signature;
}
export function adminSessionValid(raw: string | undefined) {
  const secret = adminSecret();
  if (!secret || !raw || raw.length > 512) return false;
  const parts = raw.split(".");
  if (parts.length !== 2 || !parts.every(x => /^[A-Za-z0-9_-]+$/.test(x))) return false;
  const signature = createHmac("sha256", secret).update("admin-session:" + parts[0]).digest("base64url");
  if (!safeEqual(signature, parts[1])) return false;
  try {
    const parsed = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    return Number.isFinite(parsed.exp) && parsed.exp > Date.now() &&
      parsed.exp <= Date.now() + ADMIN_SESSION_HOURS * 3600000 + 60000;
  } catch { return false; }
}
export function adminAllowed(req: NextRequest) {
  if (adminKeyAllowed(req)) return true;
  const value = req.cookies?.get(ADMIN_SESSION)?.value;
  if (!adminSessionValid(value)) return false;
  // Browsers automatically attach cookies. Require the same origin for mutations.
  const method = req.method || "GET";
  if (method !== "GET" && method !== "HEAD") {
    const origin = req.headers.get("origin");
    if (!origin || !req.nextUrl || origin !== req.nextUrl.origin) return false;
  }
  return true;
}
export const ADMIN_SESSION_COOKIE = ADMIN_SESSION;
export const ADMIN_SESSION_SECONDS = ADMIN_SESSION_HOURS * 3600;
export function ownerCookie(businessId: string, email: string) {
  const data = Buffer.from(JSON.stringify({ b: businessId, e: email, exp: Date.now() + 7 * 86400000 })).toString("base64url");
  return data + "." + mac("owner", data);
}
export function ownerFromRequest(req: NextRequest): { b: string; e: string } | null {
  try {
    const raw = req.cookies.get("nstp_owner")?.value || "";
    const [data, signature] = raw.split(".");
    if (!data || !signature || !safeEqual(signature, mac("owner", data))) return null;
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (!UUID.test(parsed.b) || typeof parsed.e !== "string" || !Number.isFinite(parsed.exp) || parsed.exp < Date.now()) return null;
    return { b: parsed.b, e: parsed.e };
  } catch { return null; }
}
export function reportCampaignSignature(id:string) { return mac("report-campaign",id); }
export function validReportCampaign(id:string,signature:string) { return UUID.test(id)&&signature.length<=100&&safeEqual(reportCampaignSignature(id),signature); }
export function unsubscribeSignature(contactId: string) { return mac("unsubscribe", contactId); }
export function validUnsubscribe(contactId: string, signature: string) {
  return UUID.test(contactId) && Boolean(signature) && safeEqual(unsubscribeSignature(contactId), signature);
}
export function emailAddress(value: unknown) {
  const valueString = typeof value === "string" ? value.trim().toLowerCase() : "";
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(valueString) && valueString.length <= 254 ? valueString : null;
}
export function cleanChanges(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const input = value as Record<string, unknown>;
  const max: Record<string, number> = { description: 1800, phone: 80, address: 300, website: 350, hours: 600, image_url: 350 };
  const out: Record<string, string> = {};
  for (const [k, maxLength] of Object.entries(max)) {
    if (typeof input[k] !== "string") continue;
    const v = input[k].trim().slice(0, maxLength);
    if ((k === "website" || k === "image_url") && v && !safePublicUrl(v)) continue;
    out[k] = v;
  }
  return out;
}
export function safePublicUrl(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replaceAll("[", "").replaceAll("]", "");
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password
      && !isIP(host) && host !== "localhost" && !host.endsWith(".local")
      && !host.endsWith(".internal") && !host.endsWith(".localhost")
      && (!url.port || url.port === "443" || url.port === "80");
  } catch { return false; }
}
export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}
export async function sendMail(to: string, subject: string, html: string, options: { idempotencyKey?: string; unsubscribeUrl?: string; text?: string } = {}) {
  const key = required("RESEND_API_KEY");
  const from = mailFrom();
  if (!emailAddress(to) || to !== emailAddress(to)) throw new Error("Invalid recipient email");
  const headers: Record<string, string> = { Authorization: "Bearer " + key, "Content-Type": "application/json" };
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;
  const emailHeaders = options.unsubscribeUrl ? {
    "List-Unsubscribe": "<" + options.unsubscribeUrl + ">",
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"
  } : undefined;
  const body = { from, reply_to: mailReplyTo(), to: [to], subject, html, ...(options.text ? {text:options.text} : {}), ...(emailHeaders ? { headers: emailHeaders } : {}) };
  const resp = await fetch("https://api.resend.com/emails", {
    method: "POST", headers, body: JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(12000)
  });
  if (!resp.ok) throw new Error("Email provider returned " + resp.status);
  return await resp.json() as { id?: string };
}
function emailShell(body: string, footer = "") {
  return '<div style="background:#f6f1e6;padding:32px 12px;font-family:Arial,sans-serif;color:#203b2a"><div style="max-width:560px;margin:auto;background:white;border:1px solid #e7e0d2;border-radius:12px;overflow:hidden"><div style="background:#183527;color:#fff;padding:26px;text-align:center"><img src="' + ORIGIN + '/images/logo.png" width="54" height="54" alt="Natural State Tourism Project" style="margin:auto auto 10px"><div style="font-size:17px;font-weight:700;letter-spacing:.8px">NATURAL STATE TOURISM PROJECT</div></div><div style="padding:30px;line-height:1.7">' + body + '</div><div style="padding:20px 30px;background:#f7f4ed;color:#596458;font-size:12px;line-height:1.7">Independent Arkansas tourism guides. <a href="' + ORIGIN + '" style="color:#416044;text-decoration:underline">naturalstatetourismproject.org</a>' + footer + '</div></div></div>';
}
export function claimHtml(business: Business, url: string) {
  return emailShell('<p>We received a request to verify ownership of <strong>' + escapeHtml(business.name) + '</strong>.</p><p>If this was you, use the secure link below to confirm your email and access the listing editor. The link expires in 24 hours.</p><p><a href="' + escapeHtml(url) + '" style="display:inline-block;background:#183527;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none">Verify my business</a></p><p>If you did not request this, you can ignore this email.</p>');
}
export function outreachHtml(business: Business, contact: Contact, options: { previewPostalAddress?: string } = {}) {
  const claimUrl = ORIGIN + "/claim/" + encodeURIComponent(business.id);
  const advertisingUrl = ORIGIN + "/advertising";
  const unsubscribeUrl = ORIGIN + "/unsubscribe?c=" + encodeURIComponent(contact.id) + "&s=" + encodeURIComponent(unsubscribeSignature(contact.id));
  const postalAddress = escapeHtml(options.previewPostalAddress ?? required("NSTP_POSTAL_ADDRESS"));
  const name = escapeHtml(business.name);
  const city = escapeHtml(business.city);
  const body = [
    '<p style="margin-top:0">Hi there,</p>',
    '<p>We have <strong>' + name + '</strong> listed in our <strong>' + city + '</strong> visitor guide, part of the Natural State Tourism Project.</p>',
    '<p>Our local guides help people discover places to eat, shop, stay and explore across Arkansas. We also want business owners to have an easy way to keep their information up to date.</p>',
    '<p><strong>Claiming and updating your basic business listing is completely free.</strong> Once verified, you can submit corrections to your description, hours, phone number, website and photos for review.</p>',
    '<p style="margin:25px 0"><a href="' + escapeHtml(claimUrl) + '" style="display:inline-block;background:#d4a753;color:#183527;padding:13px 22px;border-radius:7px;font-weight:700;text-decoration:none">Claim your free business listing</a></p>',
    '<div style="border-top:1px solid #e5e6dc;margin:26px 0 0;padding:20px 0 0"><p style="margin:0 0 8px"><strong>Want a little more visibility?</strong></p>',
    '<p style="margin:0">We also offer optional featured placements starting at $20/month and business spotlight pages for $100 one time. Those are separate from your free listing.</p>',
    '<p style="margin:10px 0 0"><a href="' + escapeHtml(advertisingUrl) + '" style="color:#416044;text-decoration:underline">See featured listing options</a></p></div>',
    '<p>Whether you advertise with us or not, your basic listing remains free.</p>',
    '<p style="margin-bottom:0">Thanks,<br><strong>Natural State Tourism Project</strong><br>Independent Arkansas tourism guides</p>'
  ].join("");
  const footer = '<p style="margin:8px 0">' + postalAddress + '</p><a href="' + escapeHtml(unsubscribeUrl) + '" style="display:inline-block;background:#fff;color:#203b2a;border:1px solid #667366;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:600">Unsubscribe from promotional and analytics emails</a>';
  return emailShell(body, footer);
}
function privateIPv4(ip: string) {
  const p = ip.split(".").map(Number);
  return p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 ||
    (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
    (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
    (p[0] === 192 && p[1] === 0 && p[2] === 0) || (p[0] === 198 && (p[1] === 18 || p[1] === 19));
}
async function approvedHost(urlString: string): Promise<URL> {
  if (!safePublicUrl(urlString)) throw new Error("Unsafe website URL");
  const url = new URL(urlString);
  const addresses = await lookup(url.hostname, { all: true });
  if (!addresses.length || addresses.some(({ address, family }) => family === 4 ? privateIPv4(address) :
      address === "::1" || address === "::" || address.startsWith("fc") || address.startsWith("fd") || address.startsWith("fe80") || address.startsWith("::ffff:"))) {
    throw new Error("Private or unavailable host");
  }
  return url;
}

type SafeResponse = { status: number; location: string; contentType: string; body: string };
async function pinnedTextRequest(url: URL, maxBytes: number, timeoutMs: number): Promise<SafeResponse> {
  // Pin the validated DNS address to the actual socket. A second DNS resolution
  // during fetch could otherwise redirect a public-looking host to a private IP.
  const candidates = await lookup(url.hostname, { all: true });
  if (!candidates.length || candidates.some(({ address, family }) =>
      family === 4 ? privateIPv4(address) :
      address === "::" || address === "::1" || address.startsWith("fc") ||
      address.startsWith("fd") || address.startsWith("fe80") ||
      address.startsWith("ff") || address.startsWith("::ffff:"))) throw new Error("Blocked unsafe website address");
  const selected = candidates.find(x => x.family === 4) || candidates[0];
  const requester = url.protocol === "https:" ? httpsRequest : httpRequest;
  return await new Promise<SafeResponse>((resolve, reject) => {
    const request = requester(url, {
      method: "GET",
      // Node 20+ enables auto family selection by default. That switches
      // the custom lookup callback to { all:true }, but our DNS-pinned
      // callback deliberately returns one address. Disable family auto
      // selection so the actual socket connects to the validated IP.
      // Node's http RequestOptions typing omits this supported socket option.
      ...({ autoSelectFamily: false } as { autoSelectFamily: boolean }),
      family: selected.family,
      headers: {
        "User-Agent": "NaturalStateTourismDirectoryBot/1.0 (+https://www.naturalstatetourismproject.org)",
        Accept: "text/html,text/plain;q=0.9,*/*;q=0.1",
        "Accept-Encoding": "identity"
      },
      lookup: (_hostname, _options, callback) => callback(null, selected.address, selected.family)
    }, response => {
      const contentType = String(response.headers["content-type"] || "");
      const location = String(response.headers.location || "");
      const contentLength = Number(response.headers["content-length"] || 0);
      if (contentLength > maxBytes) {
        request.destroy(new Error("Response exceeds limit"));
        return;
      }
      const chunks: Buffer[] = [];
      let length = 0;
      response.on("data", (chunk: Buffer) => {
        length += chunk.length;
        if (length > maxBytes) request.destroy(new Error("Response exceeds limit"));
        else chunks.push(chunk);
      });
      response.on("end", () => resolve({
        status: response.statusCode || 0, location, contentType,
        body: Buffer.concat(chunks).toString("utf8")
      }));
      response.on("error", reject);
    });
    request.setTimeout(timeoutMs, () => request.destroy(new Error("Website timed out")));
    request.on("error", reject);
    request.end();
  });
}
async function readPage(url: URL) {
  const baseDomain = url.hostname.replace(/^www\./, "");
  let current = url;
  for (let redirect = 0; redirect < 3; redirect++) {
    const response = await pinnedTextRequest(current, 250000, 6000);
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      if (!response.location) return "";
      const next = await approvedHost(new URL(response.location, current).href);
      if (next.hostname.replace(/^www\./, "") !== baseDomain) return "";
      current = next;
      continue;
    }
    if (response.status < 200 || response.status >= 300 || !response.contentType.includes("text/html")) return "";
    return response.body;
  }
  return "";
}
async function blockedPaths(origin: string): Promise<string[]> {
  try {
    const url = await approvedHost(new URL("/robots.txt", origin).href);
    const response = await pinnedTextRequest(url, 40000, 3500);
    if (response.status !== 200) return [];
    const excluded: string[] = [];
    let applies = false;
    for (const raw of response.body.split(/\r?\n/)) {
      const line = raw.split("#")[0].trim();
      const [key, ...rest] = line.split(":");
      const value = rest.join(":").trim();
      if (key?.toLowerCase() === "user-agent")
        applies = value === "*" || /NaturalStateTourismDirectoryBot/i.test(value);
      if (applies && key?.toLowerCase() === "disallow" && value.startsWith("/")) excluded.push(value);
    }
    return excluded;
  } catch { return []; }
}
export async function researchEmails(website: string): Promise<{ email: string; source_url: string; confidence: string; source_kind: "visible_text" | "mailto" }[]> {
  const root = await approvedHost(website);
  if (["facebook.com", "instagram.com", "google.com", "tripadvisor.com", "yelp.com"].some(d => root.hostname === d || root.hostname.endsWith("." + d))) return [];
  const origin = root.origin;
  const pages = [root.href, new URL("/contact", origin).href, new URL("/contact-us", origin).href];
  const disallowed = await blockedPaths(origin);
  const results = new Map<string, { email: string; source_url: string; confidence: string; source_kind: "visible_text" | "mailto" }>();
  for (const page of [...new Set(pages)].slice(0, 3)) {
    const url = await approvedHost(page);
    if (disallowed.some(path => url.pathname.startsWith(path))) continue;
    const html = await readPage(url).catch(() => "");
    const officialMailtos = new Set(
      [...html.matchAll(/\bhref\s*=\s*["']?\s*mailto:([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/gi)]
        .map(match => emailAddress(match[1])).filter((value): value is string => Boolean(value))
    );
    for (const match of html.matchAll(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi)) {
      const email = emailAddress(match[0]);
      if (!email || isAssetFilenameEmail(email) ||
        /example\.|sentry\.|wixpress\.|cloudflare\.|wordpress\.|gravatar\.|schema\.org/.test(email)) continue;
      const host = email.split("@")[1];
      const isOwnDomain = host === root.hostname.replace(/^www\./, "") || root.hostname.endsWith("." + host);
      const source_kind = officialMailtos.has(email) ? "mailto" : "visible_text";
      const previous = results.get(email);
      if (!previous || (source_kind === "mailto" && previous.source_kind !== "mailto"))
        results.set(email, { email, source_url: page, confidence: isOwnDomain ? "high" : "medium", source_kind });
    }
  }
  return [...results.values()].slice(0, 8);
}
