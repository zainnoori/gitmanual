import type { Metadata } from "next";
import { DocPage } from "../../doc";
import { AdminNav } from "../nav";
import { GrowthAdmin } from "./view";

export const metadata: Metadata = { title: "Growth (admin)", robots: { index: false, follow: false } };

// Is the site growing: views, people, sign-ups, votes and money, week by week. Only for ADMIN_GITHUB_LOGINS (checked by the API).
export default function AdminGrowthPage() {
  return (
    <DocPage eyebrow="Admin" title="Growth" wide>
      <AdminNav current="growth" />
      <GrowthAdmin />
    </DocPage>
  );
}
