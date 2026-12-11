"use client";

import { useId, useState } from "react";

// The newsletter sign-up form (app/api/newsletter). After sending, it says to check the inbox: nothing is on the list
// until the link in that email is confirmed.
// footer: the small version at the bottom of every page, with its own heading.
export function NewsletterSignup({ footer = false }: { footer?: boolean }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState(""); // never shown: only bots fill it in
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [problem, setProblem] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    setProblem(null);
    try {
      const res = await fetch("/api/newsletter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, website }) });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error || "Something went wrong. Try again in a minute.");
      setState("sent");
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "Something went wrong. Try again in a minute.");
      setState("idle");
    }
  }

  if (state === "sent")
    return (
      <div className={footer ? "nl-form nl-foot nl-sent" : "nl-form nl-sent"} role="status">
        <p>
          <b>Check your inbox.</b> We sent a link to <b>{email}</b>. Confirm it and you&apos;re on the list.
        </p>
      </div>
    );

  return (
    <form className={footer ? "nl-form nl-foot" : "nl-form"} onSubmit={send}>
      <label htmlFor={`${id}-email`} className="nl-label">
        {footer ? "Top 5 repos to try, every week" : "Your email"}
      </label>
      <div className="nl-row">
        <input
          id={`${id}-email`}
          type="email"
          name="email"
          autoComplete="email"
          spellCheck={false}
          required
          maxLength={254}
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button className={footer ? "btn btn-sm btn-go" : "btn btn-go"} type="submit" disabled={state === "sending"}>
          {state === "sending" ? "Sending…" : footer ? "Sign up" : "Get the Top 5"}
        </button>
      </div>
      <label className="rp-trap" aria-hidden="true">
        Website
        <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </label>
      {problem && (
        <p className="nl-problem" role="alert">
          {problem}
        </p>
      )}
      <p className="nl-note">{footer ? "Free newsletter. One click to unsubscribe." : "Weekly, free. Unsubscribe from any email with one click."}</p>
    </form>
  );
}
