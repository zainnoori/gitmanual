"use client";

import { useEffect, useState } from "react";
import type { ChatStats, DiagramStats } from "@/lib/budget";

type Stats = ChatStats & { logins: Record<string, string | null>; guides: { day: string; guides: number; people: number; spent: number }[]; diagrams?: DiagramStats | null };
export type AiTab = "chat" | "guides" | "diagrams";

const usd = (n: number, digits = 2) => `$${n.toFixed(digits)}`;
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });

// The AI features under Admin → AI, one tab each: the chat, written guides, and diagrams. One read for all three.
export function ChatAdmin({ tab }: { tab: AiTab }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/chat", { cache: "no-store" }).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setError(r.status === 403 ? "denied" : (j.error ?? "Couldn't load the stats."));
      setStats(j);
    });
  }, []);

  if (error === "denied")
    return (
      <p>
        Admins only. <a href={`/api/github/connect?signin=1&back=/admin/${tab}`}>Sign in with GitHub</a> with an account listed in{" "}
        <code>ADMIN_GITHUB_LOGINS</code>.
      </p>
    );
  if (error) return <p>{error}</p>;
  if (!stats) return <p>Loading…</p>;

  const today = stats.days[0];
  const total = stats.days.reduce((s, d) => ({ answers: s.answers + d.answers, spent: s.spent + d.spent }), { answers: 0, spent: 0 });
  const { answersPerDay, dailyUsd } = stats.limits;

  if (tab === "guides")
    return (
    <>
      <h2>Written guides</h2>
      <p>
        &ldquo;Write my guide&rdquo; on Haiku: 1 new guide a day per free account, 20 with Pro; saved guides are free to read and not counted.
        Last 14 days: <strong>{stats.guides.reduce((n, d) => n + d.guides, 0).toLocaleString()}</strong> guides,{" "}
        <strong>{usd(stats.guides.reduce((n, d) => n + d.spent, 0))}</strong>.
      </p>
      {stats.guides.length > 0 && (
        <div className="doc-table-wrap">
          <table className="doc-table">
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col">Guides</th>
                <th scope="col">People</th>
                <th scope="col">Spent</th>
              </tr>
            </thead>
            <tbody>
              {stats.guides.map((d) => (
                <tr key={d.day}>
                  <th scope="row">{day(d.day)}</th>
                  <td className="num">{d.guides}</td>
                  <td className="num">{d.people}</td>
                  <td className="num">{usd(d.spent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
  if (tab === "diagrams") return stats.diagrams ? <DiagramsCard d={stats.diagrams} /> : <p>No diagram numbers yet.</p>;
  return (
    <>
      <p>
        Last 14 days: <strong>{total.answers.toLocaleString()}</strong> answers, <strong>{usd(total.spent)}</strong> spent. Limits:{" "}
        {answersPerDay} answers a day per person, {usd(dailyUsd)} a day for the site. Days are UTC.
      </p>
      <p>
        Open now: <strong>{stats.live.chats}</strong> {stats.live.chats === 1 ? "chat" : "chats"}
        {stats.live.repos.length > 0 && <> ({stats.live.repos.map((r) => `${r.repo}${r.chats > 1 ? ` ×${r.chats}` : ""}`).join(", ")})</>}. Today:{" "}
        {today && today.day === new Date().toISOString().slice(0, 10) ? `${usd(today.spent)} of ${usd(dailyUsd)}` : "nothing yet"}.
      </p>

      <h2>By day</h2>
      {stats.days.length ? (
        <div className="doc-table-wrap">
          <table className="doc-table">
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col">Answers</th>
                <th scope="col">People</th>
                <th scope="col">Spent</th>
                <th scope="col">Per answer</th>
                <th scope="col">Hit the limit</th>
              </tr>
            </thead>
            <tbody>
              {stats.days.map((d) => (
                <tr key={d.day}>
                  <th scope="row">{day(d.day)}</th>
                  <td className="num">{d.answers.toLocaleString()}</td>
                  <td className="num">{d.people.toLocaleString()}</td>
                  <td className="num">
                    {usd(d.spent)}
                    {d.spent >= dailyUsd * 0.8 && " ⚠"}
                  </td>
                  <td className="num">{d.avg === null ? "–" : usd(d.avg, 4)}</td>
                  <td className="num">{d.atLimit || "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No answers yet.</p>
      )}

      <h2>Top repos</h2>
      {stats.topRepos.length ? (
        <div className="doc-table-wrap">
          <table className="doc-table">
            <thead>
              <tr>
                <th scope="col">Repo</th>
                <th scope="col">Answers</th>
                <th scope="col">People</th>
              </tr>
            </thead>
            <tbody>
              {stats.topRepos.map((r) => (
                <tr key={r.repo}>
                  <th scope="row">
                    <a href={`/${r.repo}`}>{r.repo}</a>
                  </th>
                  <td className="num">{r.answers.toLocaleString()}</td>
                  <td className="num">{r.people.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No repos yet. Many questions on one repo usually means its manual leaves people stuck.</p>
      )}

      <h2>Used all {answersPerDay} free answers</h2>
      <p>People who ran out of free answers for the day: the ones most likely to want Pro.</p>
      {stats.atLimit.length ? (
        <div className="doc-table-wrap">
          <table className="doc-table">
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col">Person</th>
                <th scope="col">Answers</th>
              </tr>
            </thead>
            <tbody>
              {stats.atLimit.map((a) => {
                const name = stats.logins[a.account];
                return (
                  <tr key={`${a.day}-${a.account}`}>
                    <th scope="row">{day(a.day)}</th>
                    <td>
                      {name ? (
                        <a href={`https://github.com/${name}`} target="_blank" rel="noreferrer">
                          @{name}
                        </a>
                      ) : (
                        <code>id {a.account}</code>
                      )}
                    </td>
                    <td className="num">{a.answers}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p>Nobody in the last 14 days.</p>
      )}
    </>
  );
}

// Free "How it fits together" diagrams on manuals (lib/diagram.ts): drawn once per repo on Haiku, then saved.
function DiagramsCard({ d }: { d: DiagramStats }) {
  const today = d.days[0]?.day === new Date().toISOString().slice(0, 10) ? d.days[0] : null;
  return (
    <>
      <h2>Diagrams</h2>
      <p>
        &ldquo;How it fits together&rdquo; on manuals, drawn on Haiku the first time someone asks, then saved for everyone (repos with a Deep
        Inspection use its diagram and aren&apos;t counted). Saved: <strong>{d.saved.toLocaleString()}</strong>
        {d.empty > 0 && <> ({d.empty.toLocaleString()} with no separate parts to draw)</>}. Last 14 days:{" "}
        <strong>{d.days.reduce((n, x) => n + x.drawn, 0).toLocaleString()}</strong> drawn, <strong>{usd(d.days.reduce((n, x) => n + x.spent, 0), 3)}</strong>.
        Today: {today ? `${today.drawn} drawn, ${usd(today.spent, 3)} of ${usd(d.limits.dailyUsd)}` : "nothing yet"}.
      </p>
      {d.days.length > 0 && (
        <div className="doc-table-wrap">
          <table className="doc-table">
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col">Drawn</th>
                <th scope="col">Spent</th>
              </tr>
            </thead>
            <tbody>
              {d.days.map((x) => (
                <tr key={x.day}>
                  <th scope="row">{day(x.day)}</th>
                  <td className="num">{x.drawn}</td>
                  <td className="num">{usd(x.spent, 3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {d.recent.length > 0 && (
        <p>
          Latest:{" "}
          {d.recent.map((r, i) => (
            <span key={r.repo}>
              {i > 0 && ", "}
              <a href={`/${r.repo}#man-arch-h`}>{r.repo}</a> ({r.parts ? `${r.parts} parts` : "no parts"})
            </span>
          ))}
        </p>
      )}
    </>
  );
}
