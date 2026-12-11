import { grades, headline } from "./rules";
import type { Finding, Inspection } from "./types";

// Fairness pass over a report, applied whenever one is read or built (lib/inspection/index.ts), never stored: saved
// reports keep their raw findings, so this can be changed or undone without rebuilding anything. It only weighs
// what the checks found by the project's scale; it never hides a finding.
// (2026-12-10: React was "Check before relying on it" for 11 of 253 CI checks failing, 59% of issues without a
// reply, and flawed packages listed by its DevTools packages rather than by react itself.)

const DAY = 86_400_000;
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const span = (days: number) => (days < 1 ? `${Math.max(1, Math.round(days * 24))} hours` : `${Math.round(days)} day${Math.round(days) === 1 ? "" : "s"}`);

// Below this share of failing checks, a big test suite's few red ones are flakiness, not a broken project.
export const FAILING_SHARE = 0.25;

// Folders whose manifests aren't what people install: examples, evals, tests, docs, scripts, tools, and packages that
// are clearly tooling (React's DevTools, ESLint or Prettier plugins, codemods, dev shells). Everything else counts as
// shipped: a monorepo's real package often has another name (n8n's is packages/cli), so a flaw there stays important.
const SIDE = /(^|\/)(examples?|samples?|demos?|evals?|fixtures?|tests?|__tests__|e2e|docs?|website|playground|benchmarks?|bench|scripts?|tools?|\.github)(\/|$)/i;
const TOOLING = /(^|[-_.])(dev-?tools?|eslint|prettier|codemods?|storybook|shell|playground|fixtures?|tests?|benchmarks?|docs?|examples?)([-_.]|$)/i;

// Whether a manifest is part of what people install ("main") or only of examples, tests and tooling ("side").
export function manifestRole(path: string): "main" | "side" {
  if (!path.includes("/")) return "main";
  if (SIDE.test(path)) return "side";
  const dir = path.split("/").slice(0, -1);
  return TOOLING.test(dir[dir.length - 1]) ? "side" : "main";
}

function failingChecks(r: Inspection, x: Finding): Finding {
  if (x.priority !== "important") return x;
  const runs = (r.facts.ci?.runs ?? []).filter((run, i, all) => all.findIndex((o) => o.name === run.name) === i);
  const failed = runs.filter((run) => run.conclusion === "failure" || run.conclusion === "timed_out").length;
  if (!runs.length || !failed || failed / runs.length >= FAILING_SHARE) return x;
  const pct = Math.max(1, Math.round((failed / runs.length) * 100));
  return {
    ...x,
    level: "note",
    priority: "improvement",
    title: `${failed} of ${runs.length} checks failing (${pct}%)`,
    text: `${x.text} That's ${pct}% of its checks: a few failing ones are common in a large test suite, and most people install a release rather than the latest code.`,
  };
}

function issueReplies(r: Inspection, x: Finding): Finding {
  if (x.level !== "risk") return x;
  const issues = (r.facts.threads?.issues ?? []).filter((t) => !t.bot && (r.scannedAt - Date.parse(t.createdAt)) / DAY >= 2);
  const m = median(issues.map((t) => (t.firstReply ? (Date.parse(t.firstReply.at) - Date.parse(t.createdAt)) / DAY : null)).filter((d): d is number => d !== null));
  // Many unanswered issues but quick answers to the rest: a busy tracker, not an abandoned one.
  if (m === null || m > 7) return x;
  return {
    ...x,
    level: "note",
    priority: x.priority ? "improvement" : x.priority,
    text: `${x.text} The ones that get an answer typically get it within ${span(m)}, so on a tracker this busy the unanswered share says more about volume than neglect.`,
  };
}

function flawedPackages(r: Inspection, x: Finding): Finding {
  if (x.priority !== "important" || !x.evidence?.length) return x;
  const paths = x.evidence.map((e) => e.path).filter((p): p is string => Boolean(p));
  if (!paths.length || paths.some((p) => manifestRole(p) === "main")) return x;
  return {
    ...x,
    level: "note",
    priority: "improvement",
    text: `${x.text} These are listed only by its examples, tests or developer tooling (${[...new Set(paths.map((p) => p.split("/").slice(0, -1).join("/")))].slice(0, 3).join(", ")}), not by what you install.`,
  };
}

function secretWording(x: Finding): Finding {
  if (x.level !== "risk" || x.text.includes("public key on purpose")) return x;
  return { ...x, text: `${x.text} Some projects embed a website's public key on purpose (scrapers and extractors often do), so check the line before assuming it leaked.` };
}

export function calibrate(r: Inspection): Inspection {
  const findings = r.findings.map((x) =>
    x.id === "tests.result" ? failingChecks(r, x) : x.id === "responsiveness.issues" ? issueReplies(r, x) : x.id === "deps.direct" ? flawedPackages(r, x) : x.id === "secrets.found" ? secretWording(x) : x,
  );
  if (findings.every((x, i) => x === r.findings[i])) return r;
  return { ...r, findings, headline: headline(findings), grades: grades(findings) };
}
