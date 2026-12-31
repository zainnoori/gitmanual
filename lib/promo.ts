// A one-time offer: 50% off the first month of Pro monthly, with a strip above the menu and a panel on /pro
// (app/promo-banner.tsx), applied by itself at checkout (app/api/pro/checkout). It runs only while both settings
// are set and the deadline hasn't passed, so it switches itself off:
//   PRO_PROMO_COUPON  a coupon made in Stripe (Product catalog → Coupons): 50% off, duration "Once"
//   PRO_PROMO_ENDS    the deadline, e.g. 2027-01-10T23:59:59-08:00 (changed in Vercel, then redeploy)
// Once it's over, the settings, this file and app/promo-banner.tsx can go.
export const PROMO_PERCENT = 50;

export type Promo = { ends: number; endsLabel: string };

const ends = () => Date.parse(process.env.PRO_PROMO_ENDS ?? "");

// The coupon to apply at checkout, or null when the offer isn't running.
export function promoCoupon(): string | null {
  const coupon = process.env.PRO_PROMO_COUPON?.trim();
  return coupon && Date.now() < ends() ? coupon : null;
}

// What pages need to show it (server only), or null when it isn't running.
export function activePromo(): Promo | null {
  if (!promoCoupon()) return null;
  const at = ends();
  const tz = "America/Los_Angeles";
  const day = new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric" }).format(at);
  const time = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(at);
  return { ends: at, endsLabel: `${day}, ${time} PT` };
}

// The discounted price in cents: Stripe rounds the amount taken off, not the price left ($8.99 → $4.49).
export const promoPrice = (cents: number) => cents - Math.round((cents * PROMO_PERCENT) / 100);

// Set in localStorage when the strip is closed.
export const PROMO_CLOSED_KEY = "gitmanual-promo-closed:newyear-2027";
