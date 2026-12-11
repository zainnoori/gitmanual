import { NextResponse } from "next/server";
import { getSetting, markHealth, risingThisWeek, setSetting } from "@/lib/db";
import { composeIssue, createBroadcast, isoWeek, MIN_ISSUE, NEWSLETTER_ENABLED, pickIssue, type NewsletterLog } from "@/lib/newsletter";

// Weekly (vercel.json, Monday 09:00 UTC, after the trending job): "Top 5 this week" as a Resend Broadcast to the
// newsletter segment (lib/newsletter.ts). Once per ISO week, however often it's called. Without NEWSLETTER_AUTOSEND=on
// the broadcast is left as a draft in Resend to check and send by hand.
//   curl -H "Authorization: Bearer $CRON_SECRET" https://<site>/api/cron/newsletter
const KEEP = 26; // issues remembered (half a year)

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!NEWSLETTER_ENABLED()) return NextResponse.json({ skipped: "The newsletter isn't set up (RESEND_NEWSLETTER_SEGMENT)." });

  const week = isoWeek();
  try {
    const log: NewsletterLog = (await getSetting<NewsletterLog>("newsletter")) ?? { issues: [] };
    if (log.issues.some((i) => i.week === week)) return NextResponse.json({ skipped: `Already done for ${week}.` });

    const repos = pickIssue(await risingThisWeek(), log);
    if (repos.length < MIN_ISSUE) {
      await markHealth("cron-newsletter", false, `${week}: only ${repos.length} new rising repos, nothing sent`);
      return NextResponse.json({ skipped: `Only ${repos.length} new rising repos this week.` });
    }

    const send = process.env.NEWSLETTER_AUTOSEND === "on";
    const broadcast = await createBroadcast(composeIssue(repos), week, send);
    if (broadcast === null) {
      await markHealth("cron-newsletter", false, `${week}: Resend refused the broadcast (see the logs)`);
      return NextResponse.json({ error: "Resend refused the broadcast." }, { status: 502 });
    }
    const names = repos.map((r) => r.fullName);
    await setSetting("newsletter", { issues: [...log.issues, { week, repos: names, broadcast, sent: send, at: Date.now() }].slice(-KEEP) } satisfies NewsletterLog);
    await markHealth("cron-newsletter", true, `${week}: ${send ? "sent" : "draft in Resend"}, ${names.join(", ")}`);
    return NextResponse.json({ week, sent: send, broadcast, repos: names });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await markHealth("cron-newsletter", false, `${week}: ${msg}`);
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
