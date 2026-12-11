import { NextResponse } from "next/server";
import { getSetting, risingThisWeek } from "@/lib/db";
import { composeIssue, isoWeek, MIN_ISSUE, NEWSLETTER_ENABLED, pickIssue, type NewsletterLog } from "@/lib/newsletter";
import { isAdmin, viewer } from "@/lib/viewer";

// For site admins (/admin/newsletter): what this week's issue would be if it went out now, and the past issues.
// Only reads; sending is the weekly job's (app/api/cron/newsletter).
const NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET() {
  const { user } = await viewer();
  if (!user || !isAdmin(user.login)) return NextResponse.json({ error: "Admins only." }, { status: 403, headers: NO_STORE });
  try {
    const log = (await getSetting<NewsletterLog>("newsletter")) ?? { issues: [] };
    const repos = pickIssue(await risingThisWeek(), log);
    return NextResponse.json(
      {
        enabled: NEWSLETTER_ENABLED(),
        autosend: process.env.NEWSLETTER_AUTOSEND === "on",
        week: isoWeek(),
        enough: repos.length >= MIN_ISSUE,
        issue: repos.length ? { repos: repos.map((r) => r.fullName), ...composeIssue(repos) } : null,
        past: [...log.issues].reverse(),
      },
      { headers: NO_STORE },
    );
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Couldn't build the preview." }, { status: 502, headers: NO_STORE });
  }
}
