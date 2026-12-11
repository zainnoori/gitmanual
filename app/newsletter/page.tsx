import type { Metadata } from "next";
import Link from "next/link";
import { NEWSLETTER_ENABLED } from "@/lib/newsletter";
import { DocPage } from "../doc";
import { NewsletterSignup } from "../newsletter-signup";

export const metadata: Metadata = {
  title: "Newsletter: Top 5 this week",
  description: "Five GitHub repos worth trying, every week, each with a setup manual for Mac, Windows and Linux. Free.",
  alternates: { canonical: "/newsletter" },
};

// Sign-up for the weekly email (lib/newsletter.ts). The list lives in Resend, not in gitmanual's database.
export default function Newsletter() {
  return (
    <DocPage eyebrow="Newsletter" title="Top 5 this week" lead="Five GitHub repos worth trying, in your inbox every week, each with a setup manual for your computer.">
      {NEWSLETTER_ENABLED() ? (
        <NewsletterSignup />
      ) : (
        <p className="nl-form">Sign-ups open soon. Meanwhile, <Link href="/shelf?rising=1">see what&apos;s rising now</Link>.</p>
      )}

      <h2>What&apos;s in it</h2>
      <ul>
        <li>The five repos that took off on GitHub this week, each in one line: what it does and who it&apos;s for.</li>
        <li>Which systems each one runs on: Mac, Windows, Linux.</li>
        <li>A link to its step-by-step manual, so trying one takes minutes, not an afternoon.</li>
      </ul>

      <h2>Your email</h2>
      <p>
        You get an email to confirm first; nothing is sent until you do. The list is kept with our email provider, Resend, used only for this
        newsletter, and every email has a one-click unsubscribe. More in the <Link href="/privacy">privacy policy</Link>.
      </p>
    </DocPage>
  );
}
