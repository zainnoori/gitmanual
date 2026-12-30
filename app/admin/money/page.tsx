import type { Metadata } from "next";
import { DocPage } from "../../doc";
import { AdminNav } from "../nav";
import { MoneyAdmin } from "../growth/view";

export const metadata: Metadata = { title: "Revenue (admin)", robots: { index: false, follow: false } };

// Pro and report revenue by month, against the AI chat cost. Only for ADMIN_GITHUB_LOGINS (checked by the API).
export default function AdminRevenuePage() {
  return (
    <DocPage eyebrow="Admin" title="Revenue" wide>
      <AdminNav current="money" />
      <MoneyAdmin />
    </DocPage>
  );
}
