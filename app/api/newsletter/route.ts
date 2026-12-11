import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { isEmail } from "@/lib/email";
import { firstTime, limit, LimitError, limitHeaders, visitor } from "@/lib/limit";
import { NEWSLETTER_ENABLED, sendConfirm } from "@/lib/newsletter";

// Newsletter sign-up, step 1 (lib/newsletter.ts): emails a confirmation link. Nothing is stored.
//   POST /api/newsletter {"email": "…", "website": ""}   (website: the hidden field only bots fill in)
// The answer is the same whether or not an email went out, so the form can't be used to probe addresses.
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
  // One confirmation email per address an hour, however many times it's entered.
  const who = createHash("sha256").update(email.toLowerCase()).digest("hex").slice(0, 20);
  if (await firstTime("newsletter-mail", who, 60 * 60 * 1000)) {
    if (!(await sendConfirm(email))) return NextResponse.json({ error: "The confirmation email couldn't be sent. Try again in a few minutes." }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
