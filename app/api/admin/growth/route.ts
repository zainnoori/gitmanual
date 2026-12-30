import { NextResponse } from "next/server";
import { growthReport } from "@/lib/growth";
import { isAdmin, viewer } from "@/lib/viewer";

// For site admins (ADMIN_GITHUB_LOGINS): the numbers on /admin/growth. Kept 10 minutes; ?fresh=1 reads them again.
const NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET(req: Request) {
  const { user } = await viewer();
  if (!user || !isAdmin(user.login)) return NextResponse.json({ error: "Admins only." }, { status: 403, headers: NO_STORE });
  try {
    return NextResponse.json(await growthReport(new URL(req.url).searchParams.get("fresh") === "1"), { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "The database didn't answer. Try again in a minute." }, { status: 503, headers: NO_STORE });
  }
}
