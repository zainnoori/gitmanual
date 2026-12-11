import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { deliver } from "./email";
import { SITE_URL } from "./site";

// The newsletter ("Top 5 this week"): double opt-in, with the list kept in Resend, never in our database.
//   1. /newsletter → POST /api/newsletter: emails a confirmation link (the address sealed inside it, valid 3 days).
//   2. The link opens /newsletter/confirm, whose button → POST /api/newsletter/confirm: the address becomes a Resend
//      contact, in the RESEND_NEWSLETTER_SEGMENT segment. A button rather than the link itself, because
//      mail scanners open links and would subscribe people who never clicked.
// Issues go out as Resend Broadcasts to that segment; Resend adds the unsubscribe link and keeps who left.
// Needs RESEND_API_KEY with full access (contacts, not just sending), SESSION_SECRET and RESEND_NEWSLETTER_SEGMENT (the
// segment's id). Until all three are set, the sign-up box and the footer link don't show.

const DAY = 86_400_000;
export const CONFIRM_DAYS = 3;
const segmentId = () => process.env.RESEND_NEWSLETTER_SEGMENT?.trim() || "";
export const NEWSLETTER_ENABLED = () => Boolean(process.env.RESEND_API_KEY && process.env.SESSION_SECRET && segmentId());

const key = () => createHash("sha256").update(`gitmanual-newsletter|${process.env.SESSION_SECRET}`).digest();

// AES-256-GCM, so the address in the link can't be read or changed (and isn't readable in logs).
export function confirmToken(email: string, now = Date.now()): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(JSON.stringify({ e: email, x: now + CONFIRM_DAYS * DAY }), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}

// The address, or null when the token is broken, changed or expired.
export function readToken(token: string | null | undefined, now = Date.now()): string | null {
  if (!token || token.length > 1000 || !process.env.SESSION_SECRET) return null;
  try {
    const raw = Buffer.from(token, "base64url");
    const d = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    const { e, x } = JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8")) as { e?: unknown; x?: unknown };
    return typeof e === "string" && typeof x === "number" && x > now ? e : null;
  } catch {
    return null;
  }
}

// One confirmation email per address an hour, even if the form is sent again (Resend keeps idempotency keys a day).
const hour = (now: number) => Math.floor(now / (DAY / 24));
const mailKey = (email: string, now: number) => createHash("sha256").update(`${email.toLowerCase()}|${hour(now)}`).digest("hex").slice(0, 32);

export async function sendConfirm(email: string, now = Date.now()): Promise<boolean> {
  const url = `${SITE_URL}/newsletter/confirm?t=${confirmToken(email, now)}`;
  const text = [
    "Hi,",
    "Confirm your email to get GitManual's Top 5 this week: five GitHub repos worth trying, each with a setup manual for your computer.",
    `Confirm: ${url}`,
    `The link works for ${CONFIRM_DAYS} days. If you didn't ask for this, ignore this email and nothing will be sent.`,
    "— GitManual",
  ].join("\n\n");
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#ffffff"><div style="max-width:560px;margin:0 auto;font:16px/1.55 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#15161a">
<p style="margin:0 0 16px">Hi,</p>
<p style="margin:0 0 16px">Confirm your email to get GitManual's <b>Top 5 this week</b>: five GitHub repos worth trying, each with a setup manual for your computer.</p>
<p style="margin:0 0 20px"><a href="${url}" style="display:inline-block;padding:10px 18px;background:#15161a;color:#ffffff;border-radius:10px;text-decoration:none;font-weight:600">Confirm my email</a></p>
<p style="margin:0 0 16px;color:#5b5d66;font-size:14px">The link works for ${CONFIRM_DAYS} days. If you didn't ask for this, ignore this email and nothing will be sent.</p>
<p style="margin:0">— GitManual</p></div></body></html>`;
  return (await deliver({ to: email, subject: "Confirm your GitManual newsletter", text, html, key: `newsletter-confirm/${mailKey(email, now)}` })) !== null;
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
