import { NextResponse } from "next/server";
import { interestStats, saveStats } from "@/lib/db";
import { isAdmin, viewer } from "@/lib/viewer";

// For site admins (ADMIN_GITHUB_LOGINS), Admin → Growth → Features: downloads, saves, and presses of buttons for
// things people can't use yet (the PDF without buying it, a Deep Inspection without Pro, the Team plan).
const NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET() {
  const { user } = await viewer();
  if (!user || !isAdmin(user.login)) return NextResponse.json({ error: "Admins only." }, { status: 403, headers: NO_STORE });
  try {
    const [pdfInterest, mdDownloads, pdfDownloads, team, inspectionInterest, saves] = await Promise.all([
      interestStats("pdf"),
      interestStats("md-download"),
      interestStats("pdf-download"),
      interestStats("team"),
      interestStats("inspection"),
      saveStats(),
    ]);
    return NextResponse.json(
      { pdfInterest, inspectionInterest, downloads: { md: mdDownloads.total, pdf: pdfDownloads.total }, teamWaitlist: team.total, saves },
      { headers: NO_STORE },
    );
  } catch {
    return NextResponse.json({ error: "The database isn't reachable right now." }, { status: 503, headers: NO_STORE });
  }
}
