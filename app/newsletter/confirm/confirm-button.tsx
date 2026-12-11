"use client";

import Link from "next/link";
import { useState } from "react";

export function ConfirmButton({ token }: { token: string }) {
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [problem, setProblem] = useState<string | null>(token ? null : "This link isn't complete. Sign up again to get a new one.");

  async function confirm() {
    setState("sending");
    setProblem(null);
    try {
      const res = await fetch("/api/newsletter/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t: token }) });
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
          <b>You&apos;re on the list.</b> The next Top 5 comes this week. Meanwhile, <Link href="/shelf?rising=1">see what&apos;s rising now</Link>.
        </p>
      </div>
    );

  return (
    <div className="nl-form">
      {token && (
        <button className="btn btn-go" type="button" onClick={confirm} disabled={state === "sending"}>
          {state === "sending" ? "Confirming…" : "Confirm my email"}
        </button>
      )}
      {problem && (
        <p className="nl-problem" role="alert">
          {problem} {!token || problem.includes("expired") ? <Link href="/newsletter">Sign up</Link> : null}
        </p>
      )}
    </div>
  );
}
