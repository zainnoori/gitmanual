"use client";

import { useEffect, useState } from "react";
import type { RepoViews } from "@/lib/db";

type Row = RepoViews & { fullName: string };
const n = (x: number) => x.toLocaleString();

export function ViewsAdmin() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<"denied" | string | null>(null);

  useEffect(() => {
    fetch("/api/admin/views", { cache: "no-store" }).then(async (r) => {
      if (r.status === 403) return setError("denied");
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setError(j.error ?? "Couldn't load.");
      setRows(j.top);
    });
  }, []);

  if (error === "denied")
    return (
      <p>
        Admins only. <a href="/api/github/connect?signin=1&back=/admin/views">Sign in with GitHub</a> with an account listed in <code>ADMIN_GITHUB_LOGINS</code>.
      </p>
    );
  if (error) return <p role="alert">{error}</p>;
  if (!rows) return <p>Loading…</p>;

  return (
    <>
      <p>
        <b>Real views</b> are counted in the browser once a manual has been on screen for 2 seconds: no crawlers, reloads before that, API calls or
        prefetches. A visitor counts once per manual per day, without cookies. The <b>old count</b> is every server load since the manual was
        added; it still orders the shelf. Days are in UTC.
      </p>
      {rows.length === 0 ? (
        <p>No real views yet: they start counting from this release.</p>
      ) : (
        <div className="doc-table-wrap">
          <table className="doc-table">
            <thead>
              <tr>
                <th scope="col">Manual</th>
                <th scope="col">Views, 7 days</th>
                <th scope="col">Visitors, 7 days</th>
                <th scope="col">Views, 30 days</th>
                <th scope="col">Visitors, 30 days</th>
                <th scope="col">Old count</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <th scope="row">
                    <a href={`/${r.fullName}`}>{r.fullName}</a>
                  </th>
                  <td className="num">{n(r.week.views)}</td>
                  <td className="num">{n(r.week.visitors)}</td>
                  <td className="num">{n(r.month.views)}</td>
                  <td className="num">{n(r.month.visitors)}</td>
                  <td className="num">{n(r.serverLoads)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
