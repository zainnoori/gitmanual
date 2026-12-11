import assert from "node:assert/strict";
import { test } from "node:test";
import { calibrate, manifestRole } from "../lib/inspection/calibrate";
import { bucketOf, strengths, triage, verdict } from "../lib/inspection/labels";
import type { Finding, Inspection } from "../lib/inspection/types";

// The cases come from real saved reports (2026-12-10): React, n8n, Next.js, papra, yt-dlp.
const now = Date.parse("2026-12-01T00:00:00Z");
const days = (n: number) => new Date(now - n * 86_400_000).toISOString();
function report(findings: Finding[], facts: Partial<Inspection["facts"]> = {}): Inspection {
  return {
    repo: "react/react",
    scannedAt: now,
    findings,
    headline: [],
    grades: {},
    facts: { repo: { stars: 250_000 }, owner: { login: "react", type: "Organization" }, ci: null, threads: null, ...facts },
  } as unknown as Inspection;
}
const ci = (failed: number, total: number) => ({
  source: "commit" as const,
  runs: Array.from({ length: total }, (_, i) => ({ name: `check ${i}`, conclusion: i < failed ? "failure" : "success", url: "" })),
});
const failing = (failed: number, total: number): Finding => ({ id: "tests.result", section: "tests", level: "note", status: "concern", priority: "important", title: `${failed} of ${total} checks failing`, text: "GitHub reports failing checks." });

test("a few failing checks in a big suite are an improvement, many stay important", () => {
  const small = calibrate(report([failing(11, 253)], { ci: ci(11, 253) })).findings[0];
  assert.equal(small.priority, "improvement");
  assert.equal(small.title, "11 of 253 checks failing (4%)");
  const many = calibrate(report([failing(30, 100)], { ci: ci(30, 100) })).findings[0];
  assert.equal(many.priority, "important");
});

test("unanswered issues on a tracker that answers quickly aren't a risk", () => {
  const issue = (age: number, reply: number | null) => ({ createdAt: days(age), closedAt: null, bot: false, firstReply: reply === null ? null : { at: days(age - reply), maintainer: true } });
  const x: Finding = { id: "responsiveness.issues", section: "responsiveness", level: "risk", status: "concern", priority: "important", title: "59% of issues get no reply", text: "Of its 50 latest issues…" };
  const quick = { issues: [issue(20, null), issue(20, null), issue(20, null), issue(20, 0.5), issue(20, 1)], prs: [] };
  assert.equal(calibrate(report([x], { threads: quick })).findings[0].level, "note");
  const slow = { issues: [issue(60, null), issue(60, null), issue(60, 20), issue(60, 30)], prs: [] };
  assert.equal(calibrate(report([x], { threads: slow })).findings[0].level, "risk");
});

test("flawed packages listed only by tooling, examples or docs aren't what you install", () => {
  for (const p of ["packages/react-devtools/package.json", "packages/react-devtools-shell/package.json", "apps/docs/package.json", "examples/with-knex/package.json", "evals/evals/agent-059/package.json"])
    assert.equal(manifestRole(p), "side", p);
  for (const p of ["package.json", "packages/cli/package.json", "packages/next/package.json", "apps/web/package.json", "frontend/package.json"]) assert.equal(manifestRole(p), "main", p);
  const deps = (...paths: string[]): Finding => ({ id: "deps.direct", section: "dependencies", level: "note", status: "concern", priority: "important", title: "11 flawed packages used directly", text: "Of the 55…", evidence: paths.map((path) => ({ label: path, path })) });
  assert.equal(calibrate(report([deps("packages/react-devtools/package.json", "packages/react-devtools-shared/package.json")])).findings[0].priority, "improvement");
  assert.equal(calibrate(report([deps("examples/with-knex/package.json", "packages/next/package.json")])).findings[0].priority, "important");
  assert.equal(calibrate(report([deps("packages/cli/package.json")])).findings[0].priority, "important");
});

test("terms, costs and people are worth knowing, and don't decide the verdict", () => {
  const license: Finding = { id: "license.kind", section: "license", level: "risk", status: "concern", priority: "important", title: "Sustainable Use License", text: "…" };
  const security: Finding = { id: "ai.security.0", section: "security", level: "risk", status: "concern", priority: "important", title: "Built for localhost", text: "…" };
  assert.equal(bucketOf(license), "know");
  assert.equal(bucketOf(security), "important");
  const r = report([license]);
  assert.equal(verdict(r).title, "No major concerns found");
  assert.match(verdict(r).text, /1 thing to know before you use it/);
  assert.equal(triage(report([license, security])).important, 1);
  assert.equal(verdict(report([license, security])).title, "Check before relying on it");
});

test("a key in shipped code stays important, with a note about public keys, once", () => {
  const x: Finding = { id: "secrets.found", section: "secrets", level: "risk", status: "concern", priority: "important", title: "1 possible secret in the code", text: "Found what look like real keys." };
  const once = calibrate(report([x]));
  assert.equal(once.findings[0].priority, "important");
  assert.match(once.findings[0].text, /public key on purpose/);
  assert.deepEqual(calibrate(once).findings, once.findings);
});

test("strengths come from the facts", () => {
  const r = report([], { contributors: Array.from({ length: 99 }, (_, i) => ({ login: `p${i}`, commits: 1 })), weeks: Array(52).fill(13), releases: [{ tag: "v1", date: days(10), prerelease: false, author: null, assets: [] }, { tag: "v2", date: days(40), prerelease: false, author: null, assets: [] }] });
  assert.deepEqual(strengths(r), ["Widely used: 250K stars", "Run by an organization (@react)", "99 contributors", "676 commits in the last year", "2 releases in the last 3 months"]);
});

test("a report with nothing to weigh comes back unchanged", () => {
  const r = report([{ id: "license.kind", section: "license", level: "good", status: "pass", title: "MIT", text: "…" }]);
  assert.equal(calibrate(r), r);
});
