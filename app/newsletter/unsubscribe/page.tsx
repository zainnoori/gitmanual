import type { Metadata } from "next";
import { DocPage } from "../../doc";
import { UnsubscribeButton } from "./unsubscribe-button";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false, follow: false } };

// Where the welcome email's unsubscribe link lands. It waits for the button, because mail scanners open links and
// would unsubscribe people who never clicked.
export default async function Unsubscribe({ searchParams }: { searchParams: Promise<{ t?: string | string[] }> }) {
  const { t } = await searchParams;
  return (
    <DocPage eyebrow="Newsletter" title="Unsubscribe" lead="Stop getting GitManual's Top 5 this week.">
      <UnsubscribeButton token={typeof t === "string" ? t : ""} />
    </DocPage>
  );
}
