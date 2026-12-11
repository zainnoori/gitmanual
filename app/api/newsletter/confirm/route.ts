import { NextResponse } from "next/server";
import { readToken, subscribe } from "@/lib/newsletter";

// Newsletter sign-up, step 2: the button on /newsletter/confirm. The token holds the address (lib/newsletter.ts).
//   POST /api/newsletter/confirm {"t": "…"}
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { t?: unknown };
  const email = readToken(typeof body.t === "string" ? body.t : null);
  if (!email) return NextResponse.json({ error: "This link has expired or isn't complete. Sign up again to get a new one." }, { status: 400 });
  if (!(await subscribe(email))) return NextResponse.json({ error: "That didn't work on our side. Try the button again in a few minutes." }, { status: 502 });
  return NextResponse.json({ ok: true });
}
