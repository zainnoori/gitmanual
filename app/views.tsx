"use client";

import { useEffect, useState } from "react";
import { SIGNED_IN_COOKIE } from "@/lib/site";
import { StarNudge } from "./star-ask";

// Real views for a manual: counted once the page has been on screen for SEEN_MS, from the browser, so crawlers,
// prefetches, server loads and API calls aren't (app/api/view). Not counted in `next dev`: that server may use the
// production database. Signed-in admins also see both counts in a corner badge.
const SEEN_MS = 2_000;
const DEV = process.env.NODE_ENV !== "production";

type Pair = { views: number; visitors: number };
type Counts = { serverLoads: number; week: Pair; month: Pair; total: Pair };

export function ManualViews({ repo }: { repo: string }) {
  useEffect(() => {
    if (DEV) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let sent = false;
    const send = () => {
      sent = true;
      const body = JSON.stringify({ repo });
      if (!navigator.sendBeacon?.("/api/view", body)) fetch("/api/view", { method: "POST", body, keepalive: true }).catch(() => {});
    };
    // Only time spent with the page visible counts toward SEEN_MS: a tab opened in the background waits until it's looked at.
    const check = () => {
      clearTimeout(timer);
      if (!sent && document.visibilityState === "visible") timer = setTimeout(send, SEEN_MS);
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [repo]);

  return (
    <>
      <AdminViews repo={repo} />
      <StarNudge key={repo} />
    </>
  );
}

const n = (x: number) => x.toLocaleString();

function AdminViews({ repo }: { repo: string }) {
  const [counts, setCounts] = useState<Counts | null>(null);
  useEffect(() => {
    // Only signed-in visitors ask; the API answers admins only.
    if (!document.cookie.split("; ").some((c) => c.startsWith(`${SIGNED_IN_COOKIE}=`))) return;
    let live = true;
    fetch(`/api/admin/views?repo=${encodeURIComponent(repo)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => live && j?.views && setCounts(j.views))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [repo]);
  if (!counts) return null;
  return (
    <details className="views-admin">
      <summary>
        <span className="views-admin-tag">Admin</span> {n(counts.month.views)} real views · 30 days
      </summary>
      <table>
        <thead>
          <tr>
            <th scope="col">Real (seen in a browser)</th>
            <th scope="col">Views</th>
            <th scope="col">Visitors</th>
          </tr>
        </thead>
        <tbody>
          {(
            [
              ["Last 7 days", counts.week],
              ["Last 30 days", counts.month],
              ["Since counting began", counts.total],
            ] as const
          ).map(([label, p]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{n(p.views)}</td>
              <td>{n(p.visitors)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Old count (server loads, all time): <b>{n(counts.serverLoads)}</b>. It includes reloads, API calls and some bots, and only orders the shelf. A visitor counts once a day.{" "}
        <a href="/admin/views">All manuals</a>
      </p>
    </details>
  );
}
