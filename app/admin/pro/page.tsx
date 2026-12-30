import type { Metadata } from "next";
import { DocPage } from "../../doc";
import { AdminNav } from "../nav";
import { PurchasesAdmin } from "../purchases/list";

export const metadata: Metadata = { title: "Pro (admin)", robots: { index: false, follow: false } };

// Pro subscriptions: who, which plan, paid until when. Only for ADMIN_GITHUB_LOGINS (checked by the API).
export default function AdminProPage() {
  return (
    <DocPage eyebrow="Admin" title="Pro" wide>
      <AdminNav current="pro" />
      <PurchasesAdmin show="pro" />
    </DocPage>
  );
}
