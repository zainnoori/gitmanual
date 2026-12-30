import type { Metadata } from "next";
import { DocPage } from "../../doc";
import { AdminNav } from "../nav";
import { ChatAdmin } from "./stats";

export const metadata: Metadata = { title: "Chat (admin)", robots: { index: false, follow: false } };

// AI chat: use, spend, the daily limits and who reached them. Only for ADMIN_GITHUB_LOGINS (checked by the API).
export default function AdminChatPage() {
  return (
    <DocPage eyebrow="Admin" title="Chat" wide>
      <AdminNav current="chat" />
      <ChatAdmin tab="chat" />
    </DocPage>
  );
}
