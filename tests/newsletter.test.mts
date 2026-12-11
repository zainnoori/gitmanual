import assert from "node:assert/strict";
import { test } from "node:test";

// Resend is never called: fetch is replaced, and the key and secret are dummies.
process.env.RESEND_API_KEY = "re_dummy";
process.env.SESSION_SECRET = "test-secret";
process.env.RESEND_NEWSLETTER_SEGMENT = "seg_1";
type Call = { url: string; method: string; body: any };
let calls: Call[] = [];
let answer: (c: Call) => Response = () => new Response("{}", { status: 200 });
globalThis.fetch = (async (url: string, init: RequestInit) => {
  const c = { url, method: init.method ?? "GET", body: init.body ? JSON.parse(String(init.body)) : undefined };
  calls.push(c);
  return answer(c);
}) as typeof fetch;
const { unsubscribeToken, readUnsubscribeToken, sendWelcome, subscribe, unsubscribe } = await import("../lib/newsletter");

test("the unsubscribe token holds the address, can't be read or changed", () => {
  const t = unsubscribeToken("a@example.com");
  assert.ok(!Buffer.from(t, "base64url").toString("latin1").includes("a@example.com"));
  assert.equal(readUnsubscribeToken(t), "a@example.com");
  const bad = t.slice(0, -2) + (t.endsWith("A") ? "BB" : "AA");
  assert.equal(readUnsubscribeToken(bad), null);
  assert.equal(readUnsubscribeToken(""), null);
  assert.equal(readUnsubscribeToken("not-a-token"), null);
});

test("the welcome email has a working unsubscribe link, one key per address a day", async () => {
  calls = [];
  const now = Date.now();
  assert.equal(await sendWelcome("b@example.com", now), true);
  const [one] = calls;
  assert.equal(one.url, "https://api.resend.com/emails");
  assert.deepEqual(one.body.to, ["b@example.com"]);
  assert.match(one.body.subject, /You're in/);
  const t = /\/newsletter\/unsubscribe\?t=([\w-]+)/.exec(one.body.text)?.[1];
  assert.equal(readUnsubscribeToken(t), "b@example.com");
  assert.match(one.body.html, /\/newsletter\/unsubscribe\?t=/);
});

test("unsubscribe: marks the contact unsubscribed; an unknown contact is fine", async () => {
  calls = [];
  assert.equal(await unsubscribe("u@example.com"), true);
  assert.equal(calls[0].method, "PATCH");
  assert.equal(calls[0].url, "https://api.resend.com/contacts/u%40example.com");
  assert.deepEqual(calls[0].body, { unsubscribed: true });
  answer = () => new Response('{"message":"not found"}', { status: 404 });
  assert.equal(await unsubscribe("gone@example.com"), true);
  answer = () => new Response('{"message":"bad key"}', { status: 401 });
  const err = console.error;
  console.error = () => {};
  assert.equal(await unsubscribe("x@example.com"), false);
  console.error = err;
  answer = () => new Response("{}", { status: 200 });
});

test("subscribe: a new contact goes in with the segment", async () => {
  calls = [];
  answer = () => new Response('{"id":"c1"}', { status: 200 });
  assert.equal(await subscribe("c@example.com"), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.resend.com/contacts");
  assert.deepEqual(calls[0].body, { email: "c@example.com", unsubscribed: false, segments: [{ id: "seg_1" }] });
});

test("subscribe: an existing contact is subscribed again and added to the segment", async () => {
  calls = [];
  answer = (c) => (c.method === "POST" && c.url.endsWith("/contacts") ? new Response('{"message":"exists"}', { status: 409 }) : new Response("{}", { status: 200 }));
  const err = console.error;
  console.error = () => {};
  assert.equal(await subscribe("d+x@example.com"), true);
  console.error = err;
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url}`),
    [
      "POST https://api.resend.com/contacts",
      "PATCH https://api.resend.com/contacts/d%2Bx%40example.com",
      "POST https://api.resend.com/contacts/d%2Bx%40example.com/segments/seg_1",
    ],
  );
  assert.deepEqual(calls[1].body, { unsubscribed: false });
});

test("subscribe: Resend refusing everything is reported as not subscribed", async () => {
  answer = () => new Response('{"message":"restricted key"}', { status: 401 });
  const err = console.error;
  console.error = () => {};
  assert.equal(await subscribe("e@example.com"), false);
  console.error = err;
  answer = () => new Response("{}", { status: 200 });
});

test("off (no sign-up box) until the key, the secret and the segment are all set", async () => {
  const { NEWSLETTER_ENABLED } = await import("../lib/newsletter");
  assert.equal(NEWSLETTER_ENABLED(), true);
  const seg = process.env.RESEND_NEWSLETTER_SEGMENT;
  process.env.RESEND_NEWSLETTER_SEGMENT = " ";
  assert.equal(NEWSLETTER_ENABLED(), false);
  process.env.RESEND_NEWSLETTER_SEGMENT = seg;
});

const repo = (fullName: string, stars = 1200, facets = " f2 os:mac os:linux ", description: string | null = "A <fast> tool & more") => ({ fullName, description, stars, language: "Rust", facets });

test("isoWeek: one issue per ISO week, across a new year", async () => {
  const { isoWeek } = await import("../lib/newsletter");
  assert.equal(isoWeek(Date.UTC(2026, 11, 14, 9)), "2026-W51"); // Monday
  assert.equal(isoWeek(Date.UTC(2026, 11, 20, 23)), "2026-W51"); // Sunday
  assert.equal(isoWeek(Date.UTC(2027, 0, 1)), "2026-W53");
  assert.equal(isoWeek(Date.UTC(2027, 0, 4)), "2027-W01");
});

test("pickIssue: five at most, skipping repos sent in the last 4 issues", async () => {
  const { pickIssue } = await import("../lib/newsletter");
  const all = ["a/1", "b/2", "c/3", "d/4", "e/5", "f/6", "g/7"].map((n) => repo(n));
  assert.deepEqual(pickIssue(all, null).map((r) => r.fullName), ["a/1", "b/2", "c/3", "d/4", "e/5"]);
  const old = (week: string, repos: string[]) => ({ week, repos, broadcast: "x", sent: true, at: 0 });
  const log = { issues: [old("W1", ["G/7"]), old("W2", ["A/1"]), old("W3", []), old("W4", []), old("W5", ["b/2"])] };
  // W1 is more than 4 issues ago, so g/7 can come back; a/1 (any case) and b/2 can't.
  assert.deepEqual(pickIssue(all, log).map((r) => r.fullName), ["c/3", "d/4", "e/5", "f/6", "g/7"]);
});

test("composeIssue: escaped, links to each manual, systems, and Resend's unsubscribe link", async () => {
  const { composeIssue } = await import("../lib/newsletter");
  const { subject, html, text } = composeIssue([repo("acme/rocket", 15400), repo("x/y", 800, " f2 ", null), repo("p/q")], Date.UTC(2026, 11, 14));
  assert.equal(subject, "Top 3 this week: rocket and more");
  assert.match(html, /A &lt;fast&gt; tool &amp; more/);
  assert.ok(!html.includes("<fast>"));
  assert.match(html, /href="[^"]*\/acme\/rocket\?utm_source=newsletter/);
  assert.match(text, /★ 15k · Rust · Runs on macOS, Linux/);
  assert.match(text, /2\. x\/y\n★ 800 · Rust\n/);
  assert.match(html, /\{\{\{RESEND_UNSUBSCRIBE_URL\}\}\}/);
  assert.match(text, /\{\{\{RESEND_UNSUBSCRIBE_URL\}\}\}/);
  assert.match(text, /December 14/);
});

test("createBroadcast: to the newsletter segment, a draft unless asked to send", async () => {
  const { createBroadcast } = await import("../lib/newsletter");
  calls = [];
  answer = () => new Response('{"id":"b_1"}', { status: 200 });
  assert.equal(await createBroadcast({ subject: "S", html: "<p>h</p>", text: "t" }, "2026-W51", false), "b_1");
  assert.equal(calls[0].url, "https://api.resend.com/broadcasts");
  assert.equal(calls[0].body.segment_id, "seg_1");
  assert.equal(calls[0].body.send, false);
  assert.equal(calls[0].body.name, "Top 5 · 2026-W51");
  answer = () => new Response('{"message":"no"}', { status: 422 });
  const err = console.error;
  console.error = () => {};
  assert.equal(await createBroadcast({ subject: "S", html: "h", text: "t" }, "w", true), null);
  console.error = err;
  answer = () => new Response("{}", { status: 200 });
});
