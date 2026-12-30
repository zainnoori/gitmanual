import { strictly } from "./db";
import { PRODUCT } from "./stripe";

// The numbers on /admin/growth: is the site growing, week by week, and is the money working. Everything is read from
// tables the site already keeps, only when an admin opens the page, and kept for CACHE_MS so reloading it doesn't
// read the database again. Days and weeks are UTC; a week starts on Monday.

export type GrowthWeek = {
  week: string; // YYYY-MM-DD, the Monday it starts on
  partial: boolean; // the current week, still going
  views: number; // manual views seen in a browser (repo_daily)
  visitors: number; // people per manual per day, added up: someone reading 3 manuals counts 3 times
  newUsers: number; // first GitHub sign-in
  saves: number;
  worked: number; // "it worked" votes
  stuck: number; // "got stuck" votes
  purchases: number;
  revenue: number; // US cents, before tax (other currencies are in `otherRevenue`)
  chatSpend: number; // US dollars, what the AI chat cost us
  diagrams: number; // architecture diagrams made
  inspections: number; // Deep Inspections run (rebuilds included)
  problems: number; // problem reports and contact messages
};

export type GrowthMonth = { month: string; revenue: number; purchases: number; chatSpend: number }; // revenue in US cents

export type GrowthReport = {
  at: number;
  weeks: GrowthWeek[];
  // Last 7 full days against the 7 before them, for the headline numbers.
  last7: Totals;
  prev7: Totals;
  pro: { month: number; year: number; cancelling: number; churned30d: number; mrr: number }; // mrr in US cents a month
  months: GrowthMonth[];
  otherRevenue: { currency: string; cents: number }[]; // last 6 months, not in US dollars
  api: { keys: number; active7d: number; uses: number };
  shelf: number;
  interest: { feature: string; last7: number; prev7: number }[]; // clicks on "coming soon" buttons
  growing: { fullName: string; last7: number; prev7: number }[];
};

type Totals = { views: number; visitors: number; newUsers: number; saves: number; worked: number; purchases: number; revenue: number };

const DAY = 864e5;
const WEEKS = 12;
const CACHE_MS = 10 * 60e3;
const NOT_TEST = "session NOT LIKE 'cs\\_test\\_%' ESCAPE '\\'";
const RUNNING = "status IN ('active', 'trialing', 'past_due') AND period_end > ?";

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const startOfDay = (ms: number) => Math.floor(ms / DAY) * DAY;
// Monday 00:00 UTC of the week `ms` is in (1 Jan 1970 was a Thursday).
const startOfWeek = (ms: number) => startOfDay(ms) - (((new Date(ms).getUTCDay() + 6) % 7) * DAY);
// A timestamp column (ms) as a UTC day, in SQL.
const dayOf = (col: string) => `strftime('%Y-%m-%d', ${col} / 1000, 'unixepoch')`;

let cached: GrowthReport | null = null;
let loading: Promise<GrowthReport> | null = null;

export function growthReport(fresh = false): Promise<GrowthReport> {
  if (!fresh && cached && Date.now() - cached.at < CACHE_MS) return Promise.resolve(cached);
  loading ??= build(Date.now())
    .then((r) => (cached = r))
    .finally(() => (loading = null));
  return loading;
}

async function build(now: number): Promise<GrowthReport> {
  const first = startOfWeek(now) - (WEEKS - 1) * 7 * DAY;
  const firstDay = iso(first);
  const today = startOfDay(now);
  const last7From = today - 7 * DAY; // the 7 full days before today
  const prev7From = today - 14 * DAY;
  const monthsFrom = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth() - 5, 1);

  return strictly(async (c) => {
    const q = async (sql: string, args: (string | number)[] = []) => (await c.execute({ sql, args })).rows;
    // Every daily series as day → number, each one query that returns at most one row a day.
    const [views, users, saves, votes, bought, spend, diagrams, inspections, problems] = await Promise.all([
      q("SELECT day, SUM(views) AS v, SUM(visitors) AS u FROM repo_daily WHERE day >= ? GROUP BY day", [firstDay]),
      q(`SELECT ${dayOf("first_seen")} AS day, COUNT(*) AS n FROM users WHERE first_seen >= ? GROUP BY day`, [first]),
      q(`SELECT ${dayOf("saved_at")} AS day, COUNT(*) AS n FROM saves WHERE saved_at >= ? GROUP BY day`, [first]),
      q(`SELECT ${dayOf("created_at")} AS day, SUM(worked) AS w, COUNT(*) - SUM(worked) AS s FROM votes WHERE created_at >= ? GROUP BY day`, [first]),
      q(`SELECT ${dayOf("paid_at")} AS day, COUNT(*) AS n, SUM(CASE WHEN currency = 'usd' THEN amount ELSE 0 END) AS cents FROM purchases WHERE paid_at >= ? AND ${NOT_TEST} GROUP BY day`, [first]),
      q("SELECT day, SUM(COALESCE(cost, reserved)) AS m FROM chat_spend WHERE day >= ? GROUP BY day", [firstDay]),
      q(`SELECT ${dayOf("made_at")} AS day, COUNT(*) AS n FROM diagrams WHERE made_at >= ? GROUP BY day`, [first]),
      q(`SELECT ${dayOf("scanned_at")} AS day, COUNT(*) AS n FROM inspection_snapshots WHERE scanned_at >= ? GROUP BY day`, [first]),
      q(`SELECT ${dayOf("created_at")} AS day, COUNT(*) AS n FROM problems WHERE created_at >= ? GROUP BY day`, [first]),
    ]);

    // One entry per day since `first`, then added up by week and by the two 7-day windows.
    const days = new Map<string, Omit<GrowthWeek, "week" | "partial">>();
    const blank = () => ({ views: 0, visitors: 0, newUsers: 0, saves: 0, worked: 0, stuck: 0, purchases: 0, revenue: 0, chatSpend: 0, diagrams: 0, inspections: 0, problems: 0 });
    const at = (day: unknown) => {
      const k = String(day);
      if (!days.has(k)) days.set(k, blank());
      return days.get(k)!;
    };
    for (const r of views) Object.assign(at(r.day), { views: Number(r.v), visitors: Number(r.u) });
    for (const r of users) at(r.day).newUsers = Number(r.n);
    for (const r of saves) at(r.day).saves = Number(r.n);
    for (const r of votes) Object.assign(at(r.day), { worked: Number(r.w), stuck: Number(r.s) });
    for (const r of bought) Object.assign(at(r.day), { purchases: Number(r.n), revenue: Number(r.cents) });
    for (const r of spend) at(r.day).chatSpend = Number(r.m) / 1e6;
    for (const r of diagrams) at(r.day).diagrams = Number(r.n);
    for (const r of inspections) at(r.day).inspections = Number(r.n);
    for (const r of problems) at(r.day).problems = Number(r.n);

    const weeks: GrowthWeek[] = [];
    for (let w = first; w <= now; w += 7 * DAY) {
      const sum = blank();
      for (let d = w; d < w + 7 * DAY; d += DAY) {
        const v = days.get(iso(d));
        if (v) for (const k of Object.keys(sum) as (keyof typeof sum)[]) sum[k] += v[k];
      }
      weeks.push({ week: iso(w), partial: w + 7 * DAY > now, ...sum, chatSpend: Math.round(sum.chatSpend * 100) / 100 });
    }
    const window = (from: number): Totals => {
      const t: Totals = { views: 0, visitors: 0, newUsers: 0, saves: 0, worked: 0, purchases: 0, revenue: 0 };
      for (let d = from; d < from + 7 * DAY; d += DAY) {
        const v = days.get(iso(d));
        if (v) for (const k of Object.keys(t) as (keyof Totals)[]) t[k] += v[k];
      }
      return t;
    };

    const [pro, months, monthSpend, other, api, shelf, interest, growing] = await Promise.all([
      q(
        `SELECT COALESCE(SUM(plan = 'month'), 0) AS m, COALESCE(SUM(plan = 'year'), 0) AS y, COALESCE(SUM(cancel_at_period_end = 1), 0) AS c,
           (SELECT COUNT(*) FROM subscriptions WHERE status = 'canceled' AND updated_at >= ?) AS churned
         FROM subscriptions WHERE ${RUNNING}`,
        [now - 30 * DAY, now],
      ),
      q(
        `SELECT strftime('%Y-%m', paid_at / 1000, 'unixepoch') AS month, COUNT(*) AS n, SUM(CASE WHEN currency = 'usd' THEN amount ELSE 0 END) AS cents
         FROM purchases WHERE paid_at >= ? AND ${NOT_TEST} GROUP BY month`,
        [monthsFrom],
      ),
      q("SELECT substr(day, 1, 7) AS month, SUM(COALESCE(cost, reserved)) AS m FROM chat_spend WHERE day >= ? GROUP BY month", [iso(monthsFrom)]),
      q(`SELECT currency, SUM(amount) AS cents FROM purchases WHERE paid_at >= ? AND currency <> 'usd' AND ${NOT_TEST} GROUP BY currency`, [monthsFrom]),
      q("SELECT COUNT(*) AS keys, COALESCE(SUM(last_used >= ?), 0) AS active, COALESCE(SUM(uses), 0) AS uses FROM api_keys WHERE blocked = 0", [now - 7 * DAY]),
      q("SELECT COUNT(*) AS n FROM repos WHERE key NOT LIKE '%@%' AND key NOT IN (SELECT key FROM repo_gone)"),
      q(
        `SELECT feature, COALESCE(SUM(CASE WHEN day >= ? THEN clicks END), 0) AS a, COALESCE(SUM(CASE WHEN day < ? THEN clicks END), 0) AS b
         FROM interest WHERE day >= ? AND day < ? GROUP BY feature ORDER BY a DESC`,
        [iso(last7From), iso(last7From), iso(prev7From), iso(today)],
      ),
      q(
        `SELECT d.key, r.full_name, d.a, d.b FROM (
           SELECT key, COALESCE(SUM(CASE WHEN day >= ? THEN views END), 0) AS a, COALESCE(SUM(CASE WHEN day < ? THEN views END), 0) AS b
           FROM repo_daily WHERE day >= ? AND day < ? GROUP BY key ORDER BY a - b DESC LIMIT 15
         ) d LEFT JOIN repos r ON r.key = d.key`,
        [iso(last7From), iso(last7From), iso(prev7From), iso(today)],
      ),
    ]);

    const monthly = new Map<string, GrowthMonth>();
    for (let m = 0; m < 6; m++) {
      const k = new Date(Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth() - 5 + m, 1)).toISOString().slice(0, 7);
      monthly.set(k, { month: k, revenue: 0, purchases: 0, chatSpend: 0 });
    }
    for (const r of months) Object.assign(monthly.get(String(r.month)) ?? {}, { revenue: Number(r.cents), purchases: Number(r.n) });
    for (const r of monthSpend) {
      const m = monthly.get(String(r.month));
      if (m) m.chatSpend = Math.round(Number(r.m) / 1e4) / 100;
    }

    const p = pro[0] ?? {};
    const month = Number(p.m ?? 0);
    const year = Number(p.y ?? 0);
    return {
      at: now,
      weeks,
      last7: window(last7From),
      prev7: window(prev7From),
      pro: {
        month,
        year,
        cancelling: Number(p.c ?? 0),
        churned30d: Number(p.churned ?? 0),
        // List prices; a member on a discount or another currency is counted at the list price.
        mrr: Math.round(month * PRODUCT.prices.month + (year * PRODUCT.prices.year) / 12),
      },
      months: [...monthly.values()],
      otherRevenue: other.map((r) => ({ currency: String(r.currency), cents: Number(r.cents) })),
      api: { keys: Number(api[0]?.keys ?? 0), active7d: Number(api[0]?.active ?? 0), uses: Number(api[0]?.uses ?? 0) },
      shelf: Number(shelf[0]?.n ?? 0),
      interest: interest.map((r) => ({ feature: String(r.feature), last7: Number(r.a), prev7: Number(r.b) })),
      growing: growing
        .filter((r) => Number(r.a) > Number(r.b))
        .map((r) => ({ fullName: r.full_name == null ? String(r.key) : String(r.full_name), last7: Number(r.a), prev7: Number(r.b) })),
    };
  });
}
