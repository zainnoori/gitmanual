import type { Metadata } from "next";
import { DocPage } from "../../doc";
import { AdminNav } from "../nav";
import { ViewsAdmin } from "./view";

export const metadata: Metadata = { title: "Views (admin)", robots: { index: false, follow: false } };

// Real views per manual (seen in a browser) beside the old server-load count. Only for ADMIN_GITHUB_LOGINS (checked by the API).
export default function AdminViewsPage() {
  return (
    <DocPage eyebrow="Admin" title="Views" wide>
      <AdminNav current="views" />
      <ViewsAdmin />
    </DocPage>
  );
}
