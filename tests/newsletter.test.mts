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
const { confirmToken, readToken, sendConfirm, subscribe, CONFIRM_DAYS } = await import("../lib/newsletter");
const DAY = 86_400_000;

test("the confirmation token holds the address, can't be read or changed, and expires", () => {
  const now = Date.now();
  const t = confirmToken("a@example.com", now);
  assert.ok(!Buffer.from(t, "base64url").toString("latin1").includes("a@example.com"));
  assert.equal(readToken(t, now), "a@example.com");
  assert.equal(readToken(t, now + (CONFIRM_DAYS - 0.1) * DAY), "a@example.com");
  assert.equal(readToken(t, now + (CONFIRM_DAYS + 0.1) * DAY), null);
  const bad = t.slice(0, -2) + (t.endsWith("A") ? "BB" : "AA");
  assert.equal(readToken(bad, now), null);
  assert.equal(readToken("", now), null);
  assert.equal(readToken("not-a-token", now), null);
});

test("the confirmation email links to /newsletter/confirm, one per address an hour", async () => {
  calls = [];
  const now = Date.now();
  assert.equal(await sendConfirm("b@example.com", now), true);
  assert.equal(await sendConfirm("B@example.com", now), true);
  const [one] = calls;
  assert.equal(one.url, "https://api.resend.com/emails");
  assert.deepEqual(one.body.to, ["b@example.com"]);
  const t = /\/newsletter\/confirm\?t=([\w-]+)/.exec(one.body.text)?.[1];
  assert.equal(readToken(t, now), "b@example.com");
  assert.match(one.body.html, /Confirm my email/);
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
