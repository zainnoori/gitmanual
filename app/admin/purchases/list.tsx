"use client";

import { useEffect, useState } from "react";
import type { AdminPurchase, AdminSubscription } from "@/lib/db";
import { stripePurchaseUrl, stripeSubscriptionUrl } from "@/lib/stripe-links";

const date = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const money = (cents: number, currency: string) => {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency.toUpperCase()}`;
  }
};
// "$9.98 + €4.99": totals kept per currency, never added across currencies.
const totals = (list: AdminPurchase[]) => {
  const by = new Map<string, number>();
  for (const p of list) by.set(p.currency, (by.get(p.currency) ?? 0) + p.amount);
  return by.size ? [...by].map(([cur, cents]) => money(cents, cur)).join(" + ") : money(0, "usd");
};

// Their page on /admin, with everything else about them.
const Buyer = ({ login, githubId }: { login: string | null; githubId: number }) => (
  <a href={`/admin/user?id=${githubId}`} title={login ? undefined : "Not in the users table"}>
    {login ? `@${login}` : `GitHub #${githubId}`}
  </a>
);

const RUNNING = new Set(["active", "trialing", "past_due"]);
// Stripe test mode (test keys) makes cs_test_ sessions: shown, tagged, and left out of the totals.
const isTest = (p: AdminPurchase) => p.session.startsWith("cs_test_");

// Two tabs under Money read the same list: one-time purchases, or Pro subscriptions.
export function PurchasesAdmin({ show }: { show: "purchases" | "pro" }) {
  const [data, setData] = useState<{ purchases: AdminPurchase[]; subscriptions: AdminSubscription[] } | null>(null);
  const [error, setError] = useState<"denied" | string | null>(null);

  useEffect(() => {
    fetch("/api/admin/purchases", { cache: "no-store" }).then(async (r) => {
      if (r.status === 403) return setError("denied");
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setError(j.error ?? "Couldn't load the purchases.");
      setData(j);
    });
  }, []);

  if (error === "denied")
    return (
      <p>
        Admins only. <a href={`/api/github/connect?signin=1&back=${show === "pro" ? "/admin/pro" : "/admin/purchases"}`}>Sign in with GitHub</a> with an account listed in{" "}
        <code>ADMIN_GITHUB_LOGINS</code>.
      </p>
    );
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p>Loading…</p>;

  const { purchases, subscriptions } = data;
  const monthAgo = Date.now() - 30 * 864e5;
  const real = purchases.filter((p) => !isTest(p));
  const recent = real.filter((p) => p.paidAt >= monthAgo);
  const tests = purchases.length - real.length;
  const running = subscriptions.filter((s) => RUNNING.has(s.status) && s.periodEnd > Date.now());
  const plans = (plan: string) => running.filter((s) => s.plan === plan).length;

  return (
    <>
      {show === "purchases" ? (
        <p>
          One-time repo purchases: <strong>{recent.length}</strong> in the last 30 days ({totals(recent)}), <strong>{real.length}</strong> in all (
          {totals(real)}){tests ? `, not counting ${tests} in test mode` : ""}. Amounts are before tax.{" "}
          <a href="/api/admin/purchases?format=csv" download>
            Download purchases as CSV
          </a>
        </p>
      ) : (
        <p>
          Pro: <strong>{running.length}</strong> running ({plans("month")} monthly, {plans("year")} yearly). Monthly revenue and cancellations are on{" "}
          <a href="/admin/money">Revenue</a>.
        </p>
      )}

      {show === "purchases" && (purchases.length ? (
        <div className="doc-table-wrap">
          <table className="doc-table">
            <thead>
              <tr>
                <th scope="col">Paid</th>
                <th scope="col">Repo</th>
                <th scope="col">Buyer</th>
                <th scope="col">Amount</th>
                <th scope="col">
                  <span className="sr-only">Email</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {purchases.map((p) => (
                <tr key={p.session}>
                  <td>{date(p.paidAt)}</td>
                  <th scope="row">
                    <a href={`/${p.fullName}`}>{p.fullName}</a>
                  </th>
                  <td>
                    <Buyer login={p.login} githubId={p.githubId} />
                  </td>
                  <td className="num">
                    {money(p.amount, p.currency)}
                    {isTest(p) ? " (test)" : ""}
                  </td>
                  <td className="admin-row-act">
                    <a className="btn btn-sm" href={`/admin/email?kind=purchase&id=${encodeURIComponent(p.session)}`}>
                      Email
                    </a>{" "}
                    <a href={stripePurchaseUrl(p.session)} target="_blank" rel="noreferrer">
                      Stripe
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No one-time purchases yet.</p>
      ))}

      {show === "pro" && (subscriptions.length ? (
        <div className="doc-table-wrap">
          <table className="doc-table">
            <thead>
              <tr>
                <th scope="col">Member</th>
                <th scope="col">Plan</th>
                <th scope="col">Status</th>
                <th scope="col">Paid until</th>
                <th scope="col">Last change</th>
                <th scope="col">
                  <span className="sr-only">Email</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {subscriptions.map((s) => (
                <tr key={s.subscription}>
                  <th scope="row">
                    <Buyer login={s.login} githubId={s.githubId} />
                  </th>
                  <td>{s.plan === "year" ? "Yearly" : s.plan === "month" ? "Monthly" : "–"}</td>
                  <td>
                    {s.status}
                    {s.cancelAtPeriodEnd && RUNNING.has(s.status) ? ", ends then" : ""}
                  </td>
                  <td>{date(s.periodEnd)}</td>
                  <td>{date(s.updatedAt)}</td>
                  <td className="admin-row-act">
                    <a className="btn btn-sm" href={`/admin/email?kind=subscription&id=${encodeURIComponent(s.subscription)}`}>
                      Email
                    </a>{" "}
                    <a href={stripeSubscriptionUrl(s.subscription)} target="_blank" rel="noreferrer">
                      Stripe
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No Pro subscriptions yet.</p>
      ))}
    </>
  );
}
