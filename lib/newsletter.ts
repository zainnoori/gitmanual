import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { NewsletterRepo } from "./db";
import { brandSender, deliver } from "./email";
import { OS_LABEL, OS_LIST } from "./os";
import { SITE_URL, proUrl } from "./site";

// The newsletter ("Top 5 this week"), one step: the address entered on /newsletter or in the footer
// (POST /api/newsletter) becomes a Resend contact in the RESEND_NEWSLETTER_SEGMENT segment right away, and gets a
// welcome email with its own unsubscribe link (/newsletter/unsubscribe). The list is kept in Resend, never in our
// database. Issues go out as Resend Broadcasts to that segment; Resend adds their unsubscribe link and keeps who left.
// Needs RESEND_API_KEY with full access (contacts, not just sending), SESSION_SECRET and RESEND_NEWSLETTER_SEGMENT (the
// segment's id). Until all three are set, the sign-up box and the footer link don't show.

const DAY = 86_400_000;
const segmentId = () => process.env.RESEND_NEWSLETTER_SEGMENT?.trim() || "";
export const NEWSLETTER_ENABLED = () => Boolean(process.env.RESEND_API_KEY && process.env.SESSION_SECRET && segmentId());

const key = () => createHash("sha256").update(`gitmanual-newsletter|${process.env.SESSION_SECRET}`).digest();

// The welcome email's unsubscribe link carries the address, sealed with AES-256-GCM so it can't be read (in logs) or
// changed to someone else's. It doesn't expire: an old welcome email still unsubscribes.
export function unsubscribeToken(email: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(JSON.stringify({ e: email, p: "u" }), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}

// The address, or null when the token is broken or changed.
export function readUnsubscribeToken(token: string | null | undefined): string | null {
  if (!token || token.length > 1000 || !process.env.SESSION_SECRET) return null;
  try {
    const raw = Buffer.from(token, "base64url");
    const d = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    const { e, p } = JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8")) as { e?: unknown; p?: unknown };
    return typeof e === "string" && p === "u" ? e : null;
  } catch {
    return null;
  }
}

// At most one welcome email per address a day, however often it's entered (Resend keeps idempotency keys a day).
const mailKey = (email: string, now: number) => createHash("sha256").update(`${email.toLowerCase()}|${Math.floor(now / DAY)}`).digest("hex").slice(0, 32);

export async function sendWelcome(email: string, now = Date.now()): Promise<boolean> {
  const unsub = `${SITE_URL}/newsletter/unsubscribe?t=${unsubscribeToken(email)}`;
  const rising = `${SITE_URL}/shelf?rising=1`;
  const text = [
    "Hi,",
    "You're subscribed to GitManual's Top 5 this week: every Monday, five GitHub repos worth trying, each with a step-by-step setup manual for your computer.",
    `Can't wait until Monday? See what's rising now: ${rising}`,
    "— GitManual",
    `Didn't sign up, or changed your mind? Unsubscribe: ${unsub}`,
  ].join("\n\n");
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#ffffff"><div style="max-width:560px;margin:0 auto;font:16px/1.55 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#15161a">
<p style="margin:0 0 16px">Hi,</p>
<p style="margin:0 0 16px">You're subscribed to GitManual's <b>Top 5 this week</b>: every Monday, five GitHub repos worth trying, each with a step-by-step setup manual for your computer.</p>
<p style="margin:0 0 20px"><a href="${rising}" style="display:inline-block;padding:10px 18px;background:#15161a;color:#ffffff;border-radius:10px;text-decoration:none;font-weight:600">See what's rising now</a></p>
<p style="margin:0 0 24px">— GitManual</p>
<p style="margin:0;font-size:13px;color:#8a8c94">Didn't sign up, or changed your mind? <a href="${unsub}" style="color:#8a8c94">Unsubscribe</a></p></div></body></html>`;
  return (await deliver({ to: email, subject: "You're in: GitManual's Top 5 this week", text, html, key: `newsletter-welcome/${mailKey(email, now)}` })) !== null;
}

async function resend(path: string, method: string, body?: unknown): Promise<Response> {
  return fetch(`https://api.resend.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
}
const why = async (res: Response) => `${res.status}: ${(await res.text().catch(() => "")).slice(0, 300)}`;

// Adds the address to the newsletter segment (or back onto it, after an unsubscribe). False when Resend refused; the
// reason is logged.
export async function subscribe(email: string): Promise<boolean> {
  if (!NEWSLETTER_ENABLED()) return false;
  const segment = segmentId();
  const created = await resend("/contacts", "POST", { email, unsubscribed: false, segments: [{ id: segment }] });
  if (created.ok) return true;
  // Already a contact (a buyer, or someone who left and came back): subscribe them again and add the segment.
  const first = await why(created);
  const at = `/contacts/${encodeURIComponent(email)}`;
  const updated = await resend(at, "PATCH", { unsubscribed: false });
  if (!updated.ok) {
    console.error(`gitmanual newsletter: Resend answered ${first}, then ${await why(updated)}`);
    return false;
  }
  const added = await resend(`${at}/segments/${encodeURIComponent(segment)}`, "POST");
  if (!added.ok) {
    console.error(`gitmanual newsletter: adding to the segment, Resend answered ${await why(added)}`);
    return false;
  }
  return true;
}

// Takes the address off every newsletter (Resend's own unsubscribe does the same). False when Resend refused.
export async function unsubscribe(email: string): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false;
  const res = await resend(`/contacts/${encodeURIComponent(email)}`, "PATCH", { unsubscribed: true });
  // Not a contact (already deleted): nothing to unsubscribe, which is what they wanted.
  if (res.ok || res.status === 404) return true;
  console.error(`gitmanual newsletter: unsubscribing, Resend answered ${await why(res)}`);
  return false;
}

// ---- The weekly issue: "Top 5 this week" (app/api/cron/newsletter) ----


export const PER_ISSUE = 5;
export const MIN_ISSUE = 3; // fewer rising repos than this and the week is skipped
// A repo isn't picked again for this many issues, so a repo that stays rising doesn't fill every issue.
export const NO_REPEAT_ISSUES = 4;

// The state kept in site_settings ("newsletter"): which weeks went out, with which repos.
export type NewsletterLog = { issues: { week: string; repos: string[]; broadcast: string; sent: boolean; at: number }[] };

// ISO week, e.g. "2026-W50": one issue per week, however often the job runs.
export function isoWeek(now = Date.now()): string {
  const d = new Date(now);
  const day = (d.getUTCDay() + 6) % 7; // Monday 0
  const thursday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 3));
  // The week's Thursday decides the year; week 1 is the one with that year's first Thursday.
  const week = 1 + Math.floor((thursday.getTime() - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / (7 * DAY));
  return `${thursday.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export function pickIssue(candidates: NewsletterRepo[], log: NewsletterLog | null): NewsletterRepo[] {
  const recent = new Set((log?.issues ?? []).slice(-NO_REPEAT_ISSUES).flatMap((i) => i.repos.map((r) => r.toLowerCase())));
  return candidates.filter((r) => !recent.has(r.fullName.toLowerCase())).slice(0, PER_ISSUE);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const stars = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1).replace(/\.0$/, "")}k` : String(n));
const systems = (facets: string) => OS_LIST.filter((os) => facets.includes(` os:${os} `)).map((os) => OS_LABEL[os]);
const oneLine = (s: string | null) => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t.length > 160 ? `${t.slice(0, 157).replace(/\s+\S*$/, "")}…` : t;
};
const manualUrl = (fullName: string) => `${SITE_URL}/${fullName}?utm_source=newsletter&utm_medium=email`;
const UNSUBSCRIBE = "{{{RESEND_UNSUBSCRIBE_URL}}}"; // Resend fills in each reader's own link

export function composeIssue(repos: NewsletterRepo[], now = Date.now()): { subject: string; html: string; text: string } {
  const date = new Date(now).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
  const subject = `Top ${repos.length} this week: ${repos[0].fullName.split("/")[1]} and more`;
  const meta = (r: NewsletterRepo) => {
    const os = systems(r.facets);
    return [`★ ${stars(r.stars)}`, r.language, os.length ? `Runs on ${os.join(", ")}` : null].filter(Boolean).join(" · ");
  };

  const text = [
    `GitManual · Top ${repos.length} this week · ${date}`,
    "Repos that took off on GitHub this week, each with a step-by-step setup manual for your computer.",
    ...repos.map((r, i) => [`${i + 1}. ${r.fullName}`, oneLine(r.description), meta(r), `Set it up: ${manualUrl(r.fullName)}`].filter(Boolean).join("\n")),
    `Before you install one, the Deep Inspection checks its license, security and upkeep: ${SITE_URL}/pro`,
    `See everything rising: ${SITE_URL}/shelf?rising=1`,
    `You get this because you signed up at gitmanual.com. Unsubscribe: ${UNSUBSCRIBE}`,
  ].join("\n\n");

  const item = (r: NewsletterRepo, i: number) => `
<tr><td style="padding:0 0 22px">
  <p style="margin:0 0 4px;font-size:13px;color:#8a8c94">${i + 1}</p>
  <p style="margin:0 0 6px;font-size:18px;font-weight:700"><a href="${esc(manualUrl(r.fullName))}" style="color:#15161a;text-decoration:none">${esc(r.fullName)}</a></p>
  ${r.description ? `<p style="margin:0 0 6px">${esc(oneLine(r.description))}</p>` : ""}
  <p style="margin:0 0 10px;font-size:14px;color:#5b5d66">${esc(meta(r))}</p>
  <a href="${esc(manualUrl(r.fullName))}" style="display:inline-block;padding:7px 14px;border:1.5px solid #15161a;border-radius:8px;color:#15161a;text-decoration:none;font-size:14px;font-weight:600">Set it up →</a>
</td></tr>`;

  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#ffffff"><div style="max-width:560px;margin:0 auto;font:16px/1.55 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#15161a">
<p style="margin:0 0 4px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#8a8c94">GitManual · ${esc(date)}</p>
<p style="margin:0 0 8px;font-size:26px;font-weight:800">Top ${repos.length} this week</p>
<p style="margin:0 0 24px;color:#5b5d66">Repos that took off on GitHub this week, each with a step-by-step setup manual for your computer.</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">${repos.map(item).join("")}</table>
<p style="margin:8px 0 16px;padding:14px 16px;background:#fff4ec;border-radius:10px">Before you install one: the <a href="${SITE_URL}${proUrl(null, "newsletter").replace(/&/g, "&amp;")}" style="color:#c2410c">Deep Inspection</a> checks its license, security and upkeep.</p>
<p style="margin:0 0 24px"><a href="${SITE_URL}/shelf?rising=1" style="color:#c2410c">See everything rising →</a></p>
<p style="margin:0;font-size:13px;color:#8a8c94">You get this because you signed up at gitmanual.com. <a href="${UNSUBSCRIBE}" style="color:#8a8c94">Unsubscribe</a></p>
</div></body></html>`;
  return { subject, html, text };
}

// Creates the week's Broadcast in Resend for the newsletter segment. NEWSLETTER_AUTOSEND=on sends it right away;
// otherwise it waits in Resend as a draft for someone to check and press Send. The broadcast's id, or null.
export async function createBroadcast(issue: { subject: string; html: string; text: string }, week: string, send: boolean): Promise<string | null> {
  const res = await resend("/broadcasts", "POST", {
    segment_id: segmentId(),
    from: brandSender().value,
    reply_to: brandSender().address,
    name: `Top 5 · ${week}`,
    send,
    ...issue,
  });
  if (!res.ok) {
    console.error(`gitmanual newsletter: creating the broadcast, Resend answered ${await why(res)}`);
    return null;
  }
  return ((await res.json().catch(() => ({}))) as { id?: string }).id ?? "";
}
