"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { type Promo, PROMO_CLOSED_KEY, PROMO_PERCENT, promoPrice } from "@/lib/promo";

// The one-time Pro offer (lib/promo.ts): the strip above the menu, the panel on /pro, and the fireworks behind both.
const money = (cents: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);

// The time now, ticking each second; null until on the page, so the first paint matches the server's HTML.
function useNow() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function left(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d}d ${pad(Math.floor((s % 86400) / 3600))}h ${pad(Math.floor((s % 3600) / 60))}m ${pad(s % 60)}s`;
}

// The strip: hidden for Pro (data-noads) and once closed (data-promo-closed), both set before the page paints by
// app/layout.tsx; not on /pro, which has the panel, nor on the admin pages; gone when the offer ends.
export function PromoBanner({ promo, month, currency }: { promo: Promo; month: number | null; currency: string }) {
  const path = usePathname();
  const now = useNow();
  const [closed, setClosed] = useState(false);

  if (closed || path === "/pro" || path.startsWith("/admin") || (now != null && now >= promo.ends)) return null;
  // Straight to Stripe's checkout (through GitHub sign-in if needed); /pro is in the menu for anyone who wants to read first.
  const href = `/api/pro/checkout?${new URLSearchParams({ plan: "month", from: "banner", ...(path !== "/" && { back: path }) })}`;
  return (
    <div className="launch promo" role="region" aria-label="Pro offer">
      <PromoSky tone="light" />
      <a href={href} rel="nofollow">
        <b className="promo-hello">Happy New Year 2027!</b>
        <span className="promo-long">
          {month ? (
            <>
              Pro monthly <s>{money(month, currency)}</s> <b>{money(promoPrice(month), currency)}</b>
            </>
          ) : (
            <>
              <b>{PROMO_PERCENT}% off</b> Pro monthly
            </>
          )}
        </span>
        <span className="promo-short">
          <b>{PROMO_PERCENT}% off</b> Pro<span className="promo-monthly"> monthly</span>
        </span>
        {now != null && (
          <span className="promo-clock" aria-hidden="true">
            <small>Offer ends in</small> <span>{left(promo.ends - now)}</span>
          </span>
        )}
        <span className="promo-go">Get Pro&nbsp;→</span>
      </a>
      <button
        className="launch-x"
        aria-label="Close"
        onClick={() => {
          setClosed(true);
          try {
            localStorage.setItem(PROMO_CLOSED_KEY, "1");
          } catch {}
        }}
      >
        ×
      </button>
    </div>
  );
}

// The panel at the top of /pro (app/pro/plans.tsx, not for Pro members): the same news, bigger.
export function PromoPanel({ promo, month, currency }: { promo: Promo; month: number | null; currency: string }) {
  const now = useNow();
  if (now != null && now >= promo.ends) return null;
  const s = now == null ? null : Math.max(0, Math.floor((promo.ends - now) / 1000));
  const units = s == null ? null : [
    [Math.floor(s / 86400), "d"],
    [Math.floor((s % 86400) / 3600), "h"],
    [Math.floor((s % 3600) / 60), "m"],
    [s % 60, "s"],
  ];
  return (
    <aside className="promo-panel" aria-label="Pro offer">
      <PromoSky zone="middle" />
      <div className="promo-panel-text">
        <strong>Happy New Year 2027</strong>
        <span>
          {month ? (
            <>
              Pro monthly <b>{money(promoPrice(month), currency)}</b> <s>{money(month, currency)}</s> for your first month
            </>
          ) : (
            <>
              <b>{PROMO_PERCENT}% off</b> Pro monthly for your first month
            </>
          )}
        </span>
      </div>
      <div className="promo-panel-time">
        <small>Offer ends in</small>
        <span className="promo-panel-clock" aria-hidden="true">
          {(units ?? [["–", "d"], ["–", "h"], ["–", "m"], ["–", "s"]]).map(([n, u]) => (
            <span key={u}>
              <b>{typeof n === "number" ? String(n).padStart(u === "d" ? 1 : 2, "0") : n}</b>
              <i>{u}</i>
            </span>
          ))}
        </span>
        <small>Ends {promo.endsLabel}</small>
      </div>
    </aside>
  );
}

// The celebration behind the offer strip (app/promo-banner.tsx) and the /pro panel: pixel fireworks that rise, burst
// and crackle, twinkling sparkles, and snow. Drawn on a small canvas scaled up with hard edges, so every spark is a
// solid square that reads at a glance. A double burst greets the visitor on arrival.
// Only decoration: hidden from screen readers, not clickable, stopped while it's off screen or the tab is hidden,
// and left out for people who ask for less motion.

// On the burnt-orange strip: white, cream and gold. On the dark panel: wrench, gold and paper.
const PALETTES = {
  light: { bursts: ["#ffffff", "#fff3b0", "#ffd75e", "#ffffff"], star: "#ffffff", snow: "#ffffff", crackle: "#fff3b0", rocket: "#ffffff" },
  dark: { bursts: ["#ff6b2c", "#ffc94d", "#f2f3f5", "#ff9a5c"], star: "#ffd75e", snow: "#f2f3f5", crackle: "#ffffff", rocket: "#ffc94d" },
};

type Spark = { x: number; y: number; px: number; py: number; vx: number; vy: number; life: number; max: number; color: string; pops: boolean };
type Rocket = { x: number; y: number; vy: number; top: number; color: string };
type Flake = { x: number; y: number; v: number; drift: number };
type Twinkle = { x: number; y: number; phase: number; speed: number; big: boolean };
type Pop = { x: number; y: number; life: number; size: number; color: string };

// "sides": the strip, text in the middle. "middle": the /pro panel, text at the left and the clock at the right.
function PromoSky({ zone = "sides", tone = "dark" }: { zone?: "sides" | "middle"; tone?: "dark" | "light" }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const colors = PALETTES[tone];
    const P = zone === "middle" ? 4 : 3; // CSS pixels per drawn pixel

    // The canvas is W×H drawn pixels, shown P times bigger without smoothing.
    let w = 0; // CSS width, for where bursts go
    let W = 0;
    let H = 0;
    const resize = () => {
      const box = canvas.parentElement!.getBoundingClientRect();
      w = box.width;
      W = Math.ceil(box.width / P);
      H = Math.ceil(box.height / P);
      canvas.width = W;
      canvas.height = H;
      canvas.style.width = `${W * P}px`;
      canvas.style.height = `${H * P}px`;
    };
    resize();

    const rand = (a: number, b: number) => a + Math.random() * (b - a);
    const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
    const dot = (x: number, y: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    };
    const plus = (x: number, y: number, arm: number, color: string, center = true) => {
      const cx = Math.round(x);
      const cy = Math.round(y);
      ctx.fillStyle = color;
      if (center) ctx.fillRect(cx, cy, 1, 1);
      for (let i = 1; i <= arm; i++) {
        ctx.fillRect(cx + i, cy, 1, 1);
        ctx.fillRect(cx - i, cy, 1, 1);
        ctx.fillRect(cx, cy + i, 1, 1);
        ctx.fillRect(cx, cy - i, 1, 1);
      }
    };

    // Where bursts go, as a share of the width: the sides of the strip, clear of the text (on a phone, the far
    // left); the empty middle of the panel (on a phone, the right).
    const spot = () => {
      const narrow = w < 760;
      const f =
        zone === "middle"
          ? narrow
            ? rand(0.7, 0.92)
            : rand(0.42, 0.62)
          : narrow
            ? rand(0.04, 0.12)
            : Math.random() < 0.5
              ? rand(0.04, 0.2)
              : rand(0.8, 0.94);
      return f * W;
    };

    // Sparkles keep off the strip's text too (the panel's text is at its edges, so anywhere there).
    const twinkleX = () => (zone === "sides" && w >= 760 ? (Math.random() < 0.5 ? rand(0, 0.24) : rand(0.76, 0.97)) * W : rand(0, W));

    const sparks: Spark[] = [];
    const rockets: Rocket[] = [];
    const pops: Pop[] = [];
    const flakes: Flake[] = Array.from({ length: Math.round(W / 14) }, () => ({ x: rand(0, W), y: rand(0, H), v: rand(2, 4), drift: rand(-1, 1) }));
    const twinkles: Twinkle[] = Array.from({ length: Math.max(4, Math.round(W / 60)) }, () => ({
      x: twinkleX(),
      y: rand(2, H - 2),
      phase: rand(0, Math.PI * 2),
      speed: rand(2, 3.5),
      big: Math.random() < 0.4,
    }));

    const launch = (x = spot()) => rockets.push({ x, y: H, vy: -rand(H * 1.6, H * 2.2), top: rand(H * 0.3, H * 0.5), color: colors.rocket });
    const burst = (x: number, y: number) => {
      const color = pick(colors.bursts);
      const second = pick(colors.bursts);
      const n = Math.round(rand(14, 18));
      const speed = rand(9, 12);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const max = rand(0.9, 1.3);
        const s = speed * rand(0.85, 1.05);
        sparks.push({ x, y, px: x, py: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: max, max, color: i % 3 ? color : second, pops: Math.random() < 0.3 });
      }
      pops.push({ x, y, life: 0.12, size: 2, color: colors.crackle }); // the flash where it bursts
    };

    // The welcome: two bursts on arrival, then one or two every couple of seconds.
    launch(zone === "middle" ? spot() : w < 760 ? W * 0.07 : W * 0.12);
    const second = setTimeout(() => launch(zone === "middle" ? spot() : w < 760 ? W * 0.12 : W * 0.88), 400);
    let next = 1.8;

    let raf = 0;
    let last = performance.now();
    let running = false;

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      ctx.clearRect(0, 0, W, H);

      // Snow
      ctx.globalAlpha = 0.85;
      for (const f of flakes) {
        f.y += f.v * dt;
        f.x += f.drift * dt;
        if (f.y > H) {
          f.y = -1;
          f.x = rand(0, W);
        }
        dot(f.x, f.y, colors.snow);
      }
      ctx.globalAlpha = 1;

      // Sparkles: a dot that grows into a plus and back.
      for (const t of twinkles) {
        t.phase += t.speed * dt;
        if (t.phase > Math.PI * 2) {
          t.phase -= Math.PI * 2;
          t.x = twinkleX();
          t.y = rand(2, H - 2);
          t.big = Math.random() < 0.4;
        }
        const s = Math.sin(t.phase);
        if (s <= 0.15) continue;
        if (s < 0.5) dot(t.x, t.y, colors.star);
        else plus(t.x, t.y, t.big && s > 0.85 ? 2 : 1, colors.star, !(t.big && s > 0.85));
      }

      // Fireworks
      next -= dt;
      if (next <= 0) {
        launch();
        if (Math.random() < 0.3) setTimeout(() => launch(), 250);
        next = rand(1.3, 2.3);
      }
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.y += r.vy * dt;
        dot(r.x, r.y, r.color);
        ctx.globalAlpha = 0.5;
        dot(r.x, r.y + 1, r.color);
        ctx.globalAlpha = 1;
        if (r.y <= r.top) {
          burst(r.x, r.y);
          rockets.splice(i, 1);
        }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.life -= dt;
        if (p.life <= 0) {
          // Some sparks crackle as they die: a tiny pop.
          if (p.pops) pops.push({ x: p.x, y: p.y, life: 0.1, size: 1, color: colors.crackle });
          sparks.splice(i, 1);
          continue;
        }
        p.px = p.x;
        p.py = p.y;
        p.vx *= 1 - 2.2 * dt; // air slows them
        p.vy = p.vy * (1 - 2.2 * dt) + 7 * dt; // and they fall
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const k = p.life / p.max;
        if (k < 0.35 && Math.random() < 0.4) continue; // flicker out
        dot(p.x, p.y, p.color);
        if (k > 0.6) {
          ctx.globalAlpha = 0.45;
          dot(p.px - p.vx * 0.06, p.py - p.vy * 0.06, p.color); // a short tail while it's fast
          ctx.globalAlpha = 1;
        }
      }
      for (let i = pops.length - 1; i >= 0; i--) {
        const q = pops[i];
        q.life -= dt;
        if (q.life <= 0) {
          pops.splice(i, 1);
          continue;
        }
        plus(q.x, q.y, q.size, q.color);
      }
      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      if (running) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };
    const seen = new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()));
    seen.observe(canvas);
    window.addEventListener("resize", resize);
    return () => {
      stop();
      clearTimeout(second);
      seen.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [zone, tone]);

  return <canvas ref={ref} className="promo-sky" aria-hidden="true" />;
}
