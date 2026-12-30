import type { Metadata } from "next";
import { DocPage } from "../../doc";
import { AdminNav } from "../nav";
import { FeaturesAdmin } from "./view";

export const metadata: Metadata = { title: "Features (admin)", robots: { index: false, follow: false } };

// What people use and ask for: downloads, saves, and presses for paid things. Only for ADMIN_GITHUB_LOGINS (checked by the API).
export default function AdminFeaturesPage() {
  return (
    <DocPage eyebrow="Admin" title="Features" wide>
      <AdminNav current="features" />
      <FeaturesAdmin />
    </DocPage>
  );
}
