"use client";

import { useEffect, useState } from "react";
import type { InterestStats, SaveStats } from "@/lib/db";

type Data = { pdfInterest: InterestStats; inspectionInterest: InterestStats; downloads: { md: number; pdf: number }; teamWaitlist: number; saves: SaveStats };

const n = (x: number) => x.toLocaleString("en-US");
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });

// The repos people pressed a button on most, as links.
function TopRepos({ repos, suffix = "" }: { repos: { repo: string; clicks: number }[]; suffix?: string }) {
  if (!repos.length) return null;
  return (
    <>
      {" "}
      Top repos:{" "}
      {repos.map((r, i) => (
        <span key={r.repo}>
          {i > 0 && ", "}
          <a href={`/${r.repo}${suffix}`}>{r.repo}</a> ({r.clicks})
        </span>
      ))}
      .
    </>
  );
}

export function FeaturesAdmin() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<"denied" | string | null>(null);

  useEffect(() => {
    fetch("/api/admin/features", { cache: "no-store" }).then(async (r) => {
      if (r.status === 403) return setError("denied");
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setError(j.error ?? "Couldn't load.");
      setData(j);
    });
  }, []);

  if (error === "denied")
    return (
      <p>
        Admins only. <a href="/api/github/connect?signin=1&back=/admin/features">Sign in with GitHub</a> with an account listed in <code>ADMIN_GITHUB_LOGINS</code>.
      </p>
    );
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p>Loading…</p>;

  const { saves, pdfInterest: pdf, inspectionInterest: insp } = data;
  return (
    <>
      <p>The last 30 days, UTC. Each visitor counts once per repo a day.</p>

      <h2>Downloads</h2>
      <p>
        <strong>{n(data.downloads.md)}</strong> Markdown manuals and <strong>{n(data.downloads.pdf)}</strong> PDF guides downloaded.
      </p>

      <h2>Saved repos</h2>
      <p>
        <strong>{n(saves.total)}</strong> saves by <strong>{n(saves.people)}</strong> {saves.people === 1 ? "person" : "people"} in all,{" "}
        {n(saves.recent)} in the last 30 days.
        {saves.top.length > 0 && (
          <>
            {" "}
            Most saved:{" "}
            {saves.top.map((r, i) => (
              <span key={r.repo}>
                {i > 0 && ", "}
                <a href={`/${r.repo}`}>{r.repo}</a> ({r.saves})
              </span>
            ))}
            .
          </>
        )}
      </p>

      <h2>Wanted, not paid for yet</h2>
      <p>People who pressed for something they don&rsquo;t have yet: the clearest sign of who might buy.</p>
      <div className="doc-table-wrap">
        <table className="doc-table">
          <thead>
            <tr>
              <th scope="col">What they pressed</th>
              <th scope="col">Last 30 days</th>
              <th scope="col">Where</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">The PDF guide, without having bought it or Pro</th>
              <td className="num">{n(pdf.total)}</td>
              <td>
                {pdf.days.length > 0 && <>Latest days: {pdf.days.slice(0, 7).map((d) => `${day(d.day)} ${d.clicks}`).join(", ")}.</>}
                <TopRepos repos={pdf.repos} />
              </td>
            </tr>
            <tr>
              <th scope="row">A Deep Inspection, signed in without Pro</th>
              <td className="num">{n(insp.total)}</td>
              <td>
                <TopRepos repos={insp.repos} suffix="/inspection" />
              </td>
            </tr>
            <tr>
              <th scope="row">The Team plan waitlist</th>
              <td className="num">{n(data.teamWaitlist)}</td>
              <td>Once a visitor a day.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </>
  );
}
