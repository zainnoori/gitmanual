"use client";

import Link from "next/link";
import { useState } from "react";

export function UnsubscribeButton({ token }: { token: string }) {
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [problem, setProblem] = useState<string | null>(token ? null : "This link isn't complete. Use the unsubscribe link at the bottom of any of our emails.");

  async function go() {
    setState("sending");
    setProblem(null);
    try {
      const res = await fetch("/api/newsletter/unsubscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t: token }) });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error || "Something went wrong. Try again in a minute.");
      setState("done");
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "Something went wrong. Try again in a minute.");
      setState("idle");
    }
  }

  if (state === "done")
    return (
      <div className="nl-form nl-sent" role="status">
        <p>
          <b>You&apos;re unsubscribed.</b> No more newsletters. Changed your mind? <Link href="/newsletter">Sign up again</Link>.
        </p>
      </div>
    );

  return (
    <div className="nl-form">
      {token && (
        <button className="btn" type="button" onClick={go} disabled={state === "sending"}>
          {state === "sending" ? "Unsubscribing…" : "Unsubscribe"}
        </button>
      )}
      {problem && (
        <p className="nl-problem" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}
