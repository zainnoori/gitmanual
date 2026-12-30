import type { Metadata } from "next";
import { DocPage } from "../../doc";
import { AdminNav } from "../nav";
import { PurchasesAdmin } from "./list";

export const metadata: Metadata = { title: "Purchases (admin)", robots: { index: false, follow: false } };

// One-time repo purchases ($4.99 a repo). Only for ADMIN_GITHUB_LOGINS (checked by the API).
export default function AdminPurchasesPage() {
  return (
    <DocPage eyebrow="Admin" title="Purchases" wide>
      <AdminNav current="purchases" />
      <PurchasesAdmin show="purchases" />
    </DocPage>
  );
}
