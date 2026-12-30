import type { Metadata } from "next";
import { DocPage } from "../../doc";
import { AdminNav } from "../nav";
import { ChatAdmin } from "../chat/stats";

export const metadata: Metadata = { title: "Guides (admin)", robots: { index: false, follow: false } };

// Written guides ("Write my guide"): how many a day and what they cost. Only for ADMIN_GITHUB_LOGINS (checked by the API).
export default function AdminGuidesPage() {
  return (
    <DocPage eyebrow="Admin" title="Guides" wide>
      <AdminNav current="guides" />
      <ChatAdmin tab="guides" />
    </DocPage>
  );
}
