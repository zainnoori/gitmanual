import { NextResponse } from "next/server";
import { proFor } from "@/lib/pro";
import { promoCoupon } from "@/lib/promo";
import { SITE_URL, sitePath } from "@/lib/site";
import { planPrices, PLANS, PRO_ENABLED, stripe, type Plan } from "@/lib/stripe";
import { viewer, type Viewer } from "@/lib/viewer";

// "Get Pro": a Stripe Checkout page (Managed Payments, so Stripe is the seller and handles tax) for the signed-in
// GitHub account. The account id goes on the session and the subscription, which is how the webhook knows whose it is.
//   POST /api/pro/checkout {"plan": "month" | "year"} → {"url": "https://checkout.stripe.com/..."}   (the button on /pro)
//   GET  /api/pro/checkout?plan=month&back=/owner/repo&from=banner → 303 to Stripe   (a link: the offer strip's button)
// The link signs in with GitHub first when needed, and lands on /pro when checkout can't open (already Pro, Stripe
// down). Opening a checkout page charges nothing, so a link is fine.
type Result = { url: string } | { error: string; status: number; pro?: boolean };

async function checkout(user: Viewer, plan: Plan, back: string | null, from?: string): Promise<Result> {
  const { pro, subscription } = await proFor(user.id);
  if (pro) return { error: "You already have Pro.", status: 409, pro: true };

  const prices = await planPrices();
  if (!prices) return { error: "Checkout is unavailable right now. Try again later.", status: 503 };

  const coupon = plan === "month" ? promoCoupon() : null;
  try {
    const meta = { github_id: String(user.id), github_login: user.login, ...(from && { from }) };
    const session = await stripe().checkout.sessions.create({
      mode: "subscription",
      managed_payments: { enabled: true },
      // While the offer runs (lib/promo.ts) its coupon is applied by itself. Stripe allows either that or a box for
      // typed codes, not both; otherwise codes made in Stripe (Product catalog → Coupons), e.g. sent from
      // /admin/email, can be typed in.
      ...(coupon ? { discounts: [{ coupon }] } : { allow_promotion_codes: true }),
      line_items: [{ price: prices[plan].id, quantity: 1 }],
      client_reference_id: String(user.id),
      ...(subscription?.customer && { customer: subscription.customer }),
      metadata: meta,
      subscription_data: { metadata: meta },
      // Back on /pro to see it worked, then on to the page they came from.
      success_url: `${SITE_URL}/pro?session_id={CHECKOUT_SESSION_ID}${back ? `&back=${encodeURIComponent(back)}` : ""}`,
      cancel_url: `${SITE_URL}/pro${back ? `?back=${encodeURIComponent(back)}` : ""}`,
    });
    if (!session.url) throw new Error("Stripe returned no checkout URL");
    return { url: session.url };
  } catch (e) {
    console.error("gitmanual pro checkout:", e);
    return { error: "Checkout is unavailable right now. Try again later.", status: 502 };
  }
}

export async function POST(req: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  const fail = (error: string, status: number, extra: Record<string, unknown> = {}) => NextResponse.json({ error, ...extra }, { status, headers });
  if (!PRO_ENABLED()) return fail("Pro isn't available on this site.", 404);

  const body = (await req.json().catch(() => ({}))) as { plan?: string; back?: string };
  const plan = body.plan as Plan;
  if (!(plan in PLANS)) return fail("Expected plan: month or year.", 400);

  const { user, settle } = await viewer();
  if (!user) return fail("Sign in with GitHub first.", 401, { signIn: true });
  const out = await checkout(user, plan, sitePath(body.back));
  return settle("url" in out ? NextResponse.json({ url: out.url }, { headers }) : fail(out.error, out.status, out.pro ? { pro: true } : {}));
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const back = sitePath(url.searchParams.get("back"));
  const plan = (url.searchParams.get("plan") ?? "month") as Plan;
  const from = /^[a-z-]{1,20}$/.test(url.searchParams.get("from") ?? "") ? url.searchParams.get("from")! : undefined;
  const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };
  const go = (to: string) => NextResponse.redirect(new URL(to, req.url), { status: 303, headers });
  const pro = `/pro${back ? `?back=${encodeURIComponent(back)}` : ""}`;
  if (!PRO_ENABLED() || !(plan in PLANS)) return go(pro);

  const { user, settle } = await viewer();
  if (!user) return settle(go(`/api/github/connect?signin=1&back=${encodeURIComponent(url.pathname + url.search)}`));
  const out = await checkout(user, plan, back, from);
  return settle("url" in out ? NextResponse.redirect(out.url, { status: 303, headers }) : go(pro));
}
