// The admin pages' own menu, on every page under /admin: the sections, then the open section's tabs. Only links:
// each page's API checks who's signed in. Every page keeps its own address, so old links still work.
const SECTIONS = [
  { id: "home", label: "Home", tabs: [{ id: "home", href: "/admin", label: "Home" }] },
  {
    id: "growth",
    label: "Growth",
    tabs: [
      { id: "growth", href: "/admin/growth", label: "Trends" },
      { id: "views", href: "/admin/views", label: "Manuals" },
      { id: "features", href: "/admin/features", label: "Features" },
    ],
  },
  // Email is the reply screen, opened from a message (or a person, a purchase); it sits under Inbox without a tab.
  { id: "inbox", label: "Inbox", tabs: [{ id: "problems", href: "/admin/problems", label: "Inbox" }], also: ["email"] },
  {
    id: "people",
    label: "People",
    tabs: [
      { id: "users", href: "/admin/users", label: "Users" },
      { id: "keys", href: "/admin/keys", label: "API keys" },
    ],
    also: ["user"],
  },
  {
    id: "money",
    label: "Money",
    tabs: [
      { id: "money", href: "/admin/money", label: "Revenue" },
      { id: "purchases", href: "/admin/purchases", label: "Purchases" },
      { id: "pro", href: "/admin/pro", label: "Pro" },
    ],
  },
  {
    id: "ai",
    label: "AI",
    tabs: [
      { id: "chat", href: "/admin/chat", label: "Chat" },
      { id: "guides", href: "/admin/guides", label: "Guides" },
      { id: "diagrams", href: "/admin/diagrams", label: "Diagrams" },
    ],
  },
  {
    id: "ads",
    label: "Ads",
    tabs: [
      { id: "sponsors", href: "/admin/sponsors", label: "Sponsors & networks" },
      { id: "advertise", href: "/admin/advertise", label: "Advertise page" },
    ],
  },
  {
    id: "site",
    label: "Site",
    tabs: [
      { id: "repos", href: "/admin/repos", label: "Repos" },
      { id: "newsletter", href: "/admin/newsletter", label: "Newsletter" },
      { id: "health", href: "/admin/health", label: "Health" },
    ],
  },
] as const satisfies readonly { id: string; label: string; tabs: readonly { id: string; href: string; label: string }[]; also?: readonly string[] }[];

type Section = (typeof SECTIONS)[number];
export type AdminPage = Section["tabs"][number]["id"] | "email" | "user";

export function AdminNav({ current }: { current: AdminPage }) {
  const open = SECTIONS.find((s) => s.tabs.some((t) => t.id === current) || ("also" in s && (s.also as readonly string[]).includes(current)));
  return (
    <nav className="admin-nav-wrap" aria-label="Admin">
      <div className="admin-nav">
        {SECTIONS.map((s) => (
          <a key={s.id} href={s.tabs[0].href} aria-current={s === open ? "page" : undefined}>
            {s.label}
          </a>
        ))}
      </div>
      {open && open.tabs.length > 1 && (
        <div className="admin-tabs" aria-label={`${open.label} pages`} role="group">
          {open.tabs.map((t) => (
            <a key={t.id} href={t.href} aria-current={t.id === current ? "page" : undefined}>
              {t.label}
            </a>
          ))}
        </div>
      )}
    </nav>
  );
}
