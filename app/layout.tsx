import type { Metadata, Viewport } from "next";
import Image from "next/image";
import Link from "next/link";
import { Analytics } from "@vercel/analytics/next";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import { AD_FREE_COOKIE, proUrl } from "@/lib/site";
import { NEWSLETTER_ENABLED } from "@/lib/newsletter";
import { activePromo, PROMO_CLOSED_KEY } from "@/lib/promo";
import { planPrices } from "@/lib/stripe";
import { PromoBanner } from "./promo-banner";
import { NewsletterSignup } from "./newsletter-signup";
import { ReportProblem } from "./report-problem";
import { LaunchBanner, Logo, NavLinks } from "./ui";
import "./globals.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display" });
const sans = Geist({ subsets: ["latin"], variable: "--font-sans" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" });

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const DESCRIPTION =
  "Paste any GitHub link and get its setup manual: will it work on your device, what you need, and the exact steps for macOS, Windows or Linux.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "gitmanual: setup manuals for open source", template: "%s · gitmanual" },
  description: DESCRIPTION,
  applicationName: "gitmanual",
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: "gitmanual", title: "gitmanual: setup manuals for open source", description: DESCRIPTION, url: "/" },
  twitter: { card: "summary_large_image", title: "gitmanual: setup manuals for open source", description: DESCRIPTION },
};

export const viewport: Viewport = { themeColor: "#f2f3f5" };

// gitmanual's own open-source repo, e.g. https://github.com/you/gitmanual. The menu's GitHub link appears once it's set.
const REPO_URL = process.env.NEXT_PUBLIC_REPO_URL || null;
// Optional: the browser extension's store page, linked from the footer and the home page.
const EXTENSION_URL = process.env.NEXT_CHROME_EXTENSION_URL || null;
const PRO = process.env.PRO_ENABLED === "on" && Boolean(process.env.STRIPE_SECRET_KEY);
// Optional: the Product Hunt launch page, shown in a strip above the menu while it's set (only producthunt.com links).
const LAUNCH_URL = /^https:\/\/(www\.)?producthunt\.com\/[^\s"]+$/.test(process.env.PRODUCT_HUNT_URL ?? "") ? process.env.PRODUCT_HUNT_URL! : null;

async function repoStars(): Promise<number | null> {
  const m = REPO_URL?.match(/github\.com\/([\w.-]+\/[\w.-]+)/);
  if (!m) return null;
  try {
    const res = await fetch(`https://api.github.com/repos/${m[1]}`, {
      headers: { Accept: "application/vnd.github+json", ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) },
      next: { revalidate: 3600 },
    });
    return res.ok ? ((await res.json()).stargazers_count as number) : null;
  } catch {
    return null;
  }
}

const NO_ADS_FLAG = `try{if(/(^|; )${AD_FREE_COOKIE}=/.test(document.cookie))document.documentElement.setAttribute("data-noads","")}catch(e){}`;

// The one-time Pro offer strip (lib/promo.ts) and the monthly price it strikes through. The price is Stripe's, kept
// for ten minutes (lib/stripe.ts); if Stripe is slow the strip goes without it rather than holding up the page.
async function promoStrip() {
  const promo = PRO ? activePromo() : null;
  if (!promo) return null;
  const prices = await Promise.race([planPrices(), new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
  const flag = `try{if(localStorage.getItem(${JSON.stringify(PROMO_CLOSED_KEY)}))document.documentElement.setAttribute("data-promo-closed","")}catch(e){}`;
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: flag }} />
      <PromoBanner promo={promo} month={prices?.month.amount ?? null} currency={prices?.month.currency ?? "usd"} />
    </>
  );
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const repo = REPO_URL?.replace(/\/$/, "") ?? null;
  return (
    // data-noads is set before the page paints, for Pro (app/carbon.tsx), so the ad's space never shows.
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: NO_ADS_FLAG }} />
        <a className="skip" href="#main">
          Skip to content
        </a>
        {LAUNCH_URL ? <LaunchBanner url={LAUNCH_URL} /> : await promoStrip()}
        <header className="nav">
          <div className="wrap nav-inner">
            <Link className="wordmark" href="/">
              <Logo />
              GitManual
            </Link>
            <NavLinks repo={REPO_URL} stars={await repoStars()} extension={EXTENSION_URL} pro={PRO} />
          </div>
        </header>
        <main id="main">{children}</main>
        <footer className="footer">
          <div className="wrap footer-grid">
            <div className="footer-brand">
              <Link className="wordmark" href="/">
                <Logo />
                GitManual
              </Link>
              <p>
                Setup manuals for open source. In any GitHub link, swap <s>hub</s> for <b>manual</b>.
              </p>
              <div className="footer-help">
                <ReportProblem mode="contact" className="btn btn-sm footer-report">
                  Contact
                </ReportProblem>
                <ReportProblem mode="site" className="btn btn-sm footer-report">
                  Report a problem
                </ReportProblem>
              </div>
              {NEWSLETTER_ENABLED() && <NewsletterSignup footer />}
            </div>
            <nav className="footer-col" aria-label="Use gitmanual">
              <h2>Use it</h2>
              <Link href="/">Look up a repo</Link>
              <Link href="/shelf">The shelf</Link>
              <Link href="/lists">Lists</Link>
              <Link href="/private">Private repos</Link>
              <Link href="/how-it-works">How it works</Link>
              <Link href="/developers">API &amp; MCP</Link>
              {NEWSLETTER_ENABLED() && <Link href="/newsletter">Newsletter</Link>}
              {PRO && <Link href={proUrl(null, "footer")}>GitManual Pro</Link>}
              <Link href="/advertise">Advertise</Link>
              {EXTENSION_URL && (
                // Google's own badge, unchanged except for size (its branding rules), linked to the store page.
                <a className="footer-badge" href={EXTENSION_URL} target="_blank" rel="noreferrer">
                  <Image src="/chrome-web-store-badge.png" alt="Available in the Chrome Web Store" width={170} height={48} />
                </a>
              )}
            </nav>
            {repo && (
              <nav className="footer-col" aria-label="Open source">
                <h2>Open source</h2>
                <a href={repo} target="_blank" rel="noreferrer">
                  GitHub&nbsp;↗
                </a>
                <a href={`${repo}/issues/new/choose`} target="_blank" rel="noreferrer">
                  Report a wrong setup&nbsp;↗
                </a>
                <a href={`${repo}/blob/main/docs/self-hosting.md`} target="_blank" rel="noreferrer">
                  Host your own&nbsp;↗
                </a>
                <a href={`${repo}#whats-in-every-manual`} target="_blank" rel="noreferrer">
                  Badge for your README&nbsp;↗
                </a>
              </nav>
            )}
          </div>
          <div className="wrap footer-base">
            <span>© {new Date().getFullYear()} gitmanual · MIT license</span>
            <nav className="footer-legal" aria-label="About this site">
              <Link href="/about">About</Link>
              <Link href="/privacy">Privacy</Link>
              <Link href="/terms">Terms</Link>
              <Link href="/contact">Contact</Link>
            </nav>
            <span>Reads public data from GitHub. Always read commands before you run them.</span>
          </div>
        </footer>
        {/* Cookie-free page views, sent only from a Vercel deployment with Analytics turned on. */}
        <Analytics />
      </body>
    </html>
  );
}
