"use client";

import { useEffect, useState } from "react";
import { REPO_URL } from "@/lib/site";
import { GitHubMark } from "./github-mark";

// Asking for a GitHub star, only at good moments and never as a condition for anything (GitHub's rules forbid
// trading stars for rewards): after "It works" on a manual (StarAsk), and once on the third manual page someone opens (StarNudge).
// The header's Star button is the third place. All three remember a click in this browser, so nobody is asked twice.
const KEY = "gitmanual-star"; // "starred" once they've clicked through, "shown" once the nudge has appeared
const SEEN = "gitmanual-manuals"; // how many manual pages this browser has opened
const NUDGE_ON = 3; // the nudge appears on the third
const NUDGE_DELAY_MS = 3_000; // and not while the page is still loading

const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {}
};
export const markStarred = () => write(KEY, "starred");

function StarLink({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <a className={className} href={REPO_URL!} target="_blank" rel="noreferrer" onClick={markStarred}>
      <GitHubMark /> {children}
    </a>
  );
}

// Under "Nice, it's running 🎉".
export function StarAsk() {
  const [starred, setStarred] = useState(true);
  useEffect(() => setStarred(read(KEY) === "starred"), []);
  if (!REPO_URL || starred) return null;
  return (
    <p className="star-ask">
      Glad it worked! A ⭐ on GitHub helps other developers find gitmanual.{" "}
      <StarLink className="btn btn-sm star-btn">Star gitmanual</StarLink>
    </p>
  );
}

// A small card in the corner on the third manual page this browser opens, once. Closing it or starring ends it for good.
export function StarNudge() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!REPO_URL || read(KEY)) return;
    const seen = (Number(read(SEEN)) || 0) + 1;
    write(SEEN, String(seen));
    if (seen < NUDGE_ON) return;
    const t = setTimeout(() => {
      write(KEY, "shown");
      setOpen(true);
    }, NUDGE_DELAY_MS);
    return () => clearTimeout(t);
  }, []);
  if (!open) return null;
  return (
    <aside className="star-nudge" aria-label="Star gitmanual on GitHub">
      <button type="button" className="star-nudge-x" aria-label="Close" onClick={() => setOpen(false)}>
        ×
      </button>
      <p>
        <b>Finding it useful? 👋</b> A ⭐ on GitHub helps other developers find gitmanual.
      </p>
      <StarLink className="btn btn-sm star-btn">Star on GitHub</StarLink>
    </aside>
  );
}
