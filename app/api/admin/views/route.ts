import { NextResponse } from "next/server";
import { repoKey, repoViews, topRepoViews } from "@/lib/db";
import { isAdmin, viewer } from "@/lib/viewer";

// For site admins: both view counts. ?repo=owner/name → {views} for one manual (its badge); none → {top} (/admin/views).
const NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET(req: Request) {
  const { user } = await viewer();
  if (!user || !isAdmin(user.login)) return NextResponse.json({ error: "Admins only." }, { status: 403, headers: NO_STORE });
  const repo = new URL(req.url).searchParams.get("repo");
  try {
    if (repo) {
      const [owner, name] = repo.split("/");
      if (!owner || !name) return NextResponse.json({ error: "Use ?repo=owner/name." }, { status: 400, headers: NO_STORE });
      return NextResponse.json({ views: await repoViews(repoKey(owner, name)) }, { headers: NO_STORE });
    }
    return NextResponse.json({ top: await topRepoViews() }, { headers: NO_STORE });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Couldn't read the counts." }, { status: 502, headers: NO_STORE });
  }
}
