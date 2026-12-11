import type { Metadata } from "next";
import { DocPage } from "../../doc";
import { ConfirmButton } from "./confirm-button";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false, follow: false } };

// Where the confirmation email's link lands. Subscribing waits for the button (see lib/newsletter.ts).
export default async function Confirm({ searchParams }: { searchParams: Promise<{ t?: string | string[] }> }) {
  const { t } = await searchParams;
  return (
    <DocPage eyebrow="Newsletter" title="Confirm your email" lead="One click and you'll get the Top 5 every week.">
      <ConfirmButton token={typeof t === "string" ? t : ""} />
    </DocPage>
  );
}
