import type { Metadata } from "next";
import { DocPage } from "../../doc";
import { AdminNav } from "../nav";
import { ChatAdmin } from "../chat/stats";

export const metadata: Metadata = { title: "Diagrams (admin)", robots: { index: false, follow: false } };

// "How it fits together" diagrams: how many are saved and what drawing them costs. Only for ADMIN_GITHUB_LOGINS (checked by the API).
export default function AdminDiagramsPage() {
  return (
    <DocPage eyebrow="Admin" title="Diagrams" wide>
      <AdminNav current="diagrams" />
      <ChatAdmin tab="diagrams" />
    </DocPage>
  );
}
