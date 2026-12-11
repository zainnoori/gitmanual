"use client";

import { useEffect, useState } from "react";
import type { NewsletterLog } from "@/lib/newsletter";

type Data = {
  enabled: boolean;
  autosend: boolean;
  week: string;
  enough: boolean;
  issue: { repos: string[]; subject: string; html: string } | null;
  past: NewsletterLog["issues"];
};

export function NewsletterAdmin() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<"denied" | string | null>(null);

  useEffect(() => {
    fetch("/api/admin/newsletter", { cache: "no-store" }).then(async (r) => {
      if (r.status === 403) return setError("denied");
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setError(j.error ?? "Couldn't load.");
      setData(j);
    });
  }, []);

  if (error === "denied")
    return (
      <p>
        Admins only. <a href="/api/github/connect?signin=1&back=/admin/newsletter">Sign in with GitHub</a> with an account listed in <code>ADMIN_GITHUB_LOGINS</code>.
      </p>
    );
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p>Loading…</p>;

  return (
    <>
      <p>
        Every Monday at 09:00 UTC the weekly job makes &ldquo;Top 5 this week&rdquo; from the repos rising on GitHub, skipping ones sent in the last
        4 issues, as a Resend Broadcast to the newsletter segment.{" "}
        {data.autosend ? <b>It sends right away (NEWSLETTER_AUTOSEND=on).</b> : <b>It stays a draft in Resend until you press Send there.</b>}
        {!data.enabled && " The newsletter isn't set up yet (RESEND_NEWSLETTER_SEGMENT), so nothing is made."}
      </p>

      <h2>This week ({data.week}), if it went out now</h2>
      {!data.issue ? (
        <p>No rising repos to send this week.</p>
      ) : (
        <>
          {!data.enough && <p role="alert">Fewer than 3 new rising repos: the job would skip this week.</p>}
          <p>
            <b>Subject:</b> {data.issue.subject}
          </p>
          <iframe title="This week's email" srcDoc={data.issue.html} sandbox="" style={{ width: "100%", maxWidth: 640, height: 900, border: "1.5px solid var(--line-strong)", borderRadius: 12, background: "#fff" }} />
        </>
      )}

      <h2>Past issues</h2>
      {data.past.length === 0 ? (
        <p>None yet.</p>
      ) : (
        <div className="doc-table-wrap">
          <table className="doc-table">
            <thead>
              <tr>
                <th scope="col">Week</th>
                <th scope="col">Status</th>
                <th scope="col">Repos</th>
              </tr>
            </thead>
            <tbody>
              {data.past.map((i) => (
                <tr key={i.week}>
                  <th scope="row">{i.week}</th>
                  <td>{i.sent ? "Sent" : "Draft in Resend"}</td>
                  <td>{i.repos.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
