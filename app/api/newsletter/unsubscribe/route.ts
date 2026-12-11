import { NextResponse } from "next/server";
import { readUnsubscribeToken, unsubscribe } from "@/lib/newsletter";

// The welcome email's unsubscribe link → /newsletter/unsubscribe → its button. The token holds the address.
// (Issues themselves use Resend's own unsubscribe link.)
//   POST /api/newsletter/unsubscribe {"t": "…"}
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { t?: unknown };
  const email = readUnsubscribeToken(typeof body.t === "string" ? body.t : null);
  if (!email) return NextResponse.json({ error: "This link isn't complete. Use the unsubscribe link at the bottom of any of our emails." }, { status: 400 });
  if (!(await unsubscribe(email))) return NextResponse.json({ error: "That didn't work on our side. Try the button again in a few minutes." }, { status: 502 });
  return NextResponse.json({ ok: true });
}
