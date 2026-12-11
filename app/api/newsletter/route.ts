import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { isEmail } from "@/lib/email";
import { firstTime, limit, LimitError, limitHeaders, visitor } from "@/lib/limit";
import { NEWSLETTER_ENABLED, sendWelcome, subscribe } from "@/lib/newsletter";

// Newsletter sign-up (lib/newsletter.ts): the address goes onto the list in Resend right away and gets a welcome email
// with an unsubscribe link. Nothing is stored in our database.
//   POST /api/newsletter {"email": "…", "website": ""}   (website: the hidden field only bots fill in)
export async function POST(req: Request) {
  if (!NEWSLETTER_ENABLED()) return NextResponse.json({ error: "The newsletter isn't open yet." }, { status: 503 });
  const body = (await req.json().catch(() => ({}))) as { email?: unknown; website?: unknown };
  if (typeof body.website === "string" && body.website) return NextResponse.json({ ok: true });
  const email = typeof body.email === "string" ? body.email.trim() : "";
  if (!isEmail(email)) return NextResponse.json({ error: "Enter one email address, like you@example.com." }, { status: 400 });
  try {
    await limit("newsletter", visitor(req.headers));
  } catch (e) {
    if (e instanceof LimitError) return NextResponse.json({ error: e.message }, { status: 429, headers: limitHeaders(e) });
    throw e;
  }
  if (!(await subscribe(email))) return NextResponse.json({ error: "That didn't work on our side. Try again in a few minutes." }, { status: 502 });
  // One welcome email per address a day, however many times it's entered. Already on the list is fine either way.
  const who = createHash("sha256").update(email.toLowerCase()).digest("hex").slice(0, 20);
  if (await firstTime("newsletter-mail", who)) await sendWelcome(email);
  return NextResponse.json({ ok: true });
}
