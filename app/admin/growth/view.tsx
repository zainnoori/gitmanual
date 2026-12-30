"use client";

import { useCallback, useEffect, useState } from "react";
import type { GrowthReport, GrowthWeek } from "@/lib/growth";

const n = (x: number) => x.toLocaleString("en-US");
const usd = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const dollars = (d: number) => `$${d.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const shortDate = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

// "+12%" against the 7 days before; "new" when there was nothing before.
function change(now: number, before: number): { text: string; dir: "up" | "down" | "flat" } {
  if (!before) return now ? { text: "new", dir: "up" } : { text: "no change", dir: "flat" };
  const pct = Math.round(((now - before) / before) * 100);
  if (pct === 0) return { text: "no change", dir: "flat" };
  return { text: `${pct > 0 ? "+" : ""}${pct}%`, dir: pct > 0 ? "up" : "down" };
}

type Metric = { key: keyof GrowthWeek; label: string; format: (v: number) => string; note?: string };
const METRICS: Metric[] = [
  { key: "views", label: "Manual views", format: n },
  { key: "visitors", label: "Visitors", format: n, note: "per manual per day, added up" },
  { key: "newUsers", label: "New users", format: n, note: "first GitHub sign-in" },
  { key: "saves", label: "Saves", format: n },
  { key: "worked", label: "“It worked” votes", format: n },
  { key: "purchases", label: "Reports bought", format: n },
  { key: "revenue", label: "Report revenue", format: usd, note: "US dollars, before tax" },
  { key: "chatSpend", label: "AI chat cost", format: dollars },
  { key: "diagrams", label: "Diagrams made", format: n },
  { key: "inspections", label: "Deep Inspections run", format: n },
  { key: "problems", label: "Problems and messages", format: n },
];

export function GrowthAdmin() {
  const [data, setData] = useState<GrowthReport | null>(null);
  const [error, setError] = useState<"denied" | string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback((fresh: boolean) => {
    setBusy(true);
    fetch(`/api/admin/growth${fresh ? "?fresh=1" : ""}`, { cache: "no-store" })
      .then(async (r) => {
        if (r.status === 403) return setError("denied");
        const j = await r.json().catch(() => ({}));
        if (!r.ok) return setError(j.error ?? "Couldn't load.");
        setError(null);
        setData(j);
      })
      .catch(() => setError("Couldn't load."))
      .finally(() => setBusy(false));
  }, []);
  useEffect(() => load(false), [load]);

  if (error === "denied")
    return (
      <p>
        Admins only. <a href="/api/github/connect?signin=1&back=/admin/growth">Sign in with GitHub</a> with an account listed in <code>ADMIN_GITHUB_LOGINS</code>.
      </p>
    );
  if (error && !data) return <p role="alert">{error}</p>;
  if (!data) return <p>Loading…</p>;

  const { last7: a, prev7: b, pro } = data;
  const tiles = [
    { label: "Manual views", value: n(a.views), ...change(a.views, b.views) },
    { label: "Visitors", value: n(a.visitors), ...change(a.visitors, b.visitors) },
    { label: "New users", value: n(a.newUsers), ...change(a.newUsers, b.newUsers) },
    { label: "Saves", value: n(a.saves), ...change(a.saves, b.saves) },
    { label: "“It worked” votes", value: n(a.worked), ...change(a.worked, b.worked) },
    { label: "Report revenue", value: usd(a.revenue), ...change(a.revenue, b.revenue) },
  ];
  const conversion = (w: { purchases: number; visitors: number }) => (w.visitors ? `${((w.purchases / w.visitors) * 100).toFixed(2)}%` : "—");

  return (
    <div className="growth">
      <p className="growth-meta">
        Last 7 full days against the 7 before them. Days and weeks are UTC; weeks start on Monday. Read {new Date(data.at).toLocaleTimeString()}{" "}
        <button type="button" className="btn btn-sm" onClick={() => load(true)} disabled={busy}>
          {busy ? "Reading…" : "Read again"}
        </button>
        {error && <span role="alert"> {error}</span>}
      </p>

      <ul className="admin-tiles growth-tiles">
        {tiles.map((t) => (
          <li key={t.label}>
            <div>
              <span className="admin-tile-value">{t.value}</span>
              <span className="admin-tile-label">{t.label}</span>
              <small className={`growth-change ${t.dir}`}>
                <span aria-hidden="true">{t.dir === "up" ? "▲ " : t.dir === "down" ? "▼ " : ""}</span>
                {t.text}
              </small>
            </div>
          </li>
        ))}
        <li>
          <a href="/admin/purchases">
            <span className="admin-tile-value">{usd(pro.mrr)}</span>
            <span className="admin-tile-label">Pro, a month</span>
            <small>
              {n(pro.month + pro.year)} members ({pro.month} monthly, {pro.year} yearly)
            </small>
          </a>
        </li>
        <li>
          <div>
            <span className="admin-tile-value">{n(data.shelf)}</span>
            <span className="admin-tile-label">Manuals on the shelf</span>
          </div>
        </li>
      </ul>

      <h2>Week by week</h2>
      <p>The last 12 weeks. The light bar is this week so far. Hover a bar for its number; the table below has them all.</p>
      <div className="growth-grid">
        {METRICS.map((m) => (
          <WeekChart key={m.key} metric={m} weeks={data.weeks} />
        ))}
      </div>

      <WeekTable weeks={data.weeks} conversion={conversion} />

      <h2>Money</h2>
      <p>
        Pro at list prices: <b>{usd(pro.mrr)} a month</b> from {n(pro.month + pro.year)} {pro.month + pro.year === 1 ? "member" : "members"}.{" "}
        {pro.cancelling} {pro.cancelling === 1 ? "is" : "are"} set to cancel at the end of their period; {pro.churned30d} cancelled in the last 30 days.
      </p>
      <div className="doc-table-wrap">
        <table className="doc-table">
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Reports bought</th>
              <th scope="col">Report revenue</th>
              <th scope="col">AI chat cost</th>
              <th scope="col">Reports minus chat cost</th>
            </tr>
          </thead>
          <tbody>
            {data.months.map((m) => (
              <tr key={m.month}>
                <th scope="row">{monthName(m.month)}</th>
                <td className="num">{n(m.purchases)}</td>
                <td className="num">{usd(m.revenue)}</td>
                <td className="num">{dollars(m.chatSpend)}</td>
                <td className="num">{dollars(m.revenue / 100 - m.chatSpend)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="growth-note">
        Report revenue is in US dollars before tax and Stripe&rsquo;s fee. Pro is paid through Stripe subscriptions and isn&rsquo;t in this table; ads
        are on <a href="/admin/sponsors">Ads</a>.
        {data.otherRevenue.length > 0 && <> Also paid in other currencies: {data.otherRevenue.map((o) => `${(o.cents / 100).toFixed(2)} ${o.currency.toUpperCase()}`).join(", ")}.</>}
      </p>

      <h2>Growing fastest</h2>
      {data.growing.length ? (
        <>
          <p>Manuals with the most extra views in the last 7 days, against the 7 before.</p>
          <div className="doc-table-wrap">
            <table className="doc-table">
              <thead>
                <tr>
                  <th scope="col">Manual</th>
                  <th scope="col">Views, last 7 days</th>
                  <th scope="col">The 7 before</th>
                  <th scope="col">Change</th>
                </tr>
              </thead>
              <tbody>
                {data.growing.map((g) => (
                  <tr key={g.fullName}>
                    <th scope="row">
                      <a href={`/${g.fullName}`}>{g.fullName}</a>
                    </th>
                    <td className="num">{n(g.last7)}</td>
                    <td className="num">{n(g.prev7)}</td>
                    <td className="num">{change(g.last7, g.prev7).text}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p>No manual got more views than the week before.</p>
      )}

      <h2>Asked for, not built yet</h2>
      {data.interest.length ? (
        <>
          <p>Clicks on &ldquo;coming soon&rdquo; buttons, one per visitor, manual and day.</p>
          <div className="doc-table-wrap">
            <table className="doc-table">
              <thead>
                <tr>
                  <th scope="col">Feature</th>
                  <th scope="col">Last 7 days</th>
                  <th scope="col">The 7 before</th>
                </tr>
              </thead>
              <tbody>
                {data.interest.map((i) => (
                  <tr key={i.feature}>
                    <th scope="row">{i.feature}</th>
                    <td className="num">{n(i.last7)}</td>
                    <td className="num">{n(i.prev7)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p>No clicks on &ldquo;coming soon&rdquo; buttons in the last 14 days.</p>
      )}

      <h2>API and MCP</h2>
      <p>
        {n(data.api.keys)} {data.api.keys === 1 ? "key" : "keys"}, {n(data.api.active7d)} used in the last 7 days, {n(data.api.uses)} requests in all.
        Per-key use is on <a href="/admin/keys">API keys</a>.
      </p>

      <h2>Not measured here yet</h2>
      <ul className="growth-gaps">
        <li>Where visitors come from (Google, GitHub badges, the extension, the newsletter): Vercel Analytics → Referrers.</li>
        <li>Google search clicks, impressions and pages indexed: Search Console.</li>
        <li>Newsletter subscribers and opens: Resend → Audiences and Broadcasts.</li>
        <li>Chrome extension users: Chrome Web Store developer dashboard.</li>
        <li>Database usage against the Turso plan: Turso dashboard → Usage.</li>
      </ul>
    </div>
  );
}

// One metric's 12 weeks as bars, on its own scale (small multiples: never two measures on one axis).
function WeekChart({ metric, weeks }: { metric: Metric; weeks: GrowthWeek[] }) {
  const values = weeks.map((w) => Number(w[metric.key]));
  const max = Math.max(...values, 0);
  const full = weeks.filter((w) => !w.partial);
  const last = full.at(-1);
  const before = full.at(-2);
  const W = 240;
  const H = 72;
  const gap = 2;
  const bw = (W - gap * (weeks.length - 1)) / weeks.length;
  const c = last && before ? change(Number(last[metric.key]), Number(before[metric.key])) : null;
  return (
    <figure className="growth-chart">
      <figcaption>
        <span className="growth-chart-label">{metric.label}</span>
        <span className="growth-chart-value">{last ? metric.format(Number(last[metric.key])) : "—"}</span>
        <small>
          last full week{c ? `, ${c.text}` : ""}
          {metric.note ? ` · ${metric.note}` : ""}
        </small>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${metric.label}, the last 12 weeks: ${weeks.map((w) => `${shortDate(w.week)} ${metric.format(Number(w[metric.key]))}`).join(", ")}`}>
        <line x1="0" x2={W} y1={H - 0.5} y2={H - 0.5} className="growth-base" />
        {weeks.map((w, i) => {
          const v = values[i];
          const h = max ? Math.max(v ? 2 : 0, (v / max) * (H - 4)) : 0;
          const x = i * (bw + gap);
          return (
            <g key={w.week} className={`growth-bar${w.partial ? " partial" : ""}`}>
              {/* The whole column is the hover target, so short bars are easy to point at. */}
              <rect x={x} y="0" width={bw} height={H} className="growth-hit" />
              <rect x={x} y={H - h} width={bw} height={h} rx={Math.min(3, bw / 2)} />
              <title>{`Week of ${shortDate(w.week)}${w.partial ? " (so far)" : ""}: ${metric.format(v)}`}</title>
            </g>
          );
        })}
      </svg>
      <div className="growth-axis" aria-hidden="true">
        <span>{shortDate(weeks[0].week)}</span>
        <span>this week</span>
      </div>
    </figure>
  );
}

function WeekTable({ weeks, conversion }: { weeks: GrowthWeek[]; conversion: (w: GrowthWeek) => string }) {
  const csv = () => {
    const head = ["week_starting", ...METRICS.map((m) => m.key), "stuck", "conversion"];
    const rows = weeks.map((w) => [w.week, ...METRICS.map((m) => w[m.key]), w.stuck, conversion(w)].join(","));
    const url = URL.createObjectURL(new Blob([[head.join(","), ...rows].join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `gitmanual-growth-${weeks.at(-1)?.week ?? "weeks"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <details className="growth-table">
      <summary>All weeks as a table</summary>
      <p>
        <button type="button" className="btn btn-sm" onClick={csv}>
          Download as CSV
        </button>
      </p>
      <div className="doc-table-wrap">
        <table className="doc-table">
          <thead>
            <tr>
              <th scope="col">Week of</th>
              {METRICS.map((m) => (
                <th key={m.key} scope="col">
                  {m.label}
                </th>
              ))}
              <th scope="col">Bought per visitor</th>
            </tr>
          </thead>
          <tbody>
            {[...weeks].reverse().map((w) => (
              <tr key={w.week}>
                <th scope="row">
                  {shortDate(w.week)}
                  {w.partial ? " (so far)" : ""}
                </th>
                {METRICS.map((m) => (
                  <td key={m.key} className="num">
                    {m.format(Number(w[m.key]))}
                  </td>
                ))}
                <td className="num">{conversion(w)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
