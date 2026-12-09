import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { countRealView } from "@/lib/db";
import { visitor } from "@/lib/limit";
import { today } from "@/lib/sponsor";

// Real views: the manual page sends {repo: "owner/name"} here once it has been on screen for a moment (app/views.tsx).
// Crawlers, server loads, prefetches and API calls never get here. A visitor is a hash of their IP (already hashed
// with the day, lib/limit.ts), their browser and the repo: nothing stored leads back to an address.
const BOTS = /bot|crawl|spider|slurp|preview|fetch|curl|wget|python|headless|lighthouse|monitor|facebookexternalhit|embedly/i;
const REPO = /^[a-z0-9-]{1,39}\/[a-z0-9._-]{1,100}$/;

export async function POST(req: Request) {
  const ua = req.headers.get("user-agent") ?? "";
  // sendBeacon posts the JSON as text, so it's read as text either way.
  const body = await req.text().catch(() => "");
  let repo = "";
  try {
    repo = String((JSON.parse(body) as { repo?: unknown }).repo ?? "").toLowerCase();
  } catch {}
  if (ua && !BOTS.test(ua) && REPO.test(repo)) {
    const seen = createHash("sha256").update(`${visitor(req.headers)}|${ua}|${repo}|${process.env.SESSION_SECRET ?? ""}`).digest("hex").slice(0, 24);
    await countRealView(repo, seen, today());
  }
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
