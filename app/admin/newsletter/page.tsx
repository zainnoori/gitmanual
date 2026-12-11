import type { Metadata } from "next";
import { DocPage } from "../../doc";
import { AdminNav } from "../nav";
import { NewsletterAdmin } from "./view";

export const metadata: Metadata = { title: "Newsletter (admin)", robots: { index: false, follow: false } };

// This week's "Top 5" as it would go out now, and the issues already made. Only for ADMIN_GITHUB_LOGINS (checked by the API).
export default function AdminNewsletterPage() {
  return (
    <DocPage eyebrow="Admin" title="Newsletter" wide>
      <AdminNav current="newsletter" />
      <NewsletterAdmin />
    </DocPage>
  );
}
