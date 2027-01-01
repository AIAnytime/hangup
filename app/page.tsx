"use client";
import { useEffect, useRef, useState } from "react";
import { HANGUP, CAREFUL, TACTICS, TACTIC_LABEL, type Level, type Tactic } from "@/lib/policy";
import { useCall, type Run } from "@/lib/use-call";

const WORD: Record<Level, string> = { quiet: "Listening", careful: "Careful", hangup: "Hang up" };
const SAMPLES = [
  { file: "ssa", name: "Social Security arrest", lang: "English" },
  { file: "zelle", name: "Bank fraud desk and Zelle", lang: "Spanish" },
  { file: "genuine", name: "Real bank call", lang: "English" },
];
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

function Icon({ d }: { d: string }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
}
const ICON = {
  mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3M5 11a7 7 0 0 0 14 0M12 18v3",
  tab: "M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM8 21h8M12 17v4",
  file: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M10 17v-4M14 17v-2",
  play: "M7 5l11 7-11 7z",
  stop: "M7 7h10v10H7z",
};

// Risk over the call, with the two lines where the word on the left changes.
function RiskLine({ points, until }: { points: { at: number; r: number }[]; until: number }) {
  const W = 320, H = 64, end = Math.max(until, 20);
  const xy = (p: { at: number; r: number }) => [(p.at / end) * W, H - 2 - p.r * (H - 4)];
  let d = `M0 ${H - 2}`;
  points.forEach((p) => { const [x, y] = xy(p); d += ` H${x.toFixed(1)} V${y.toFixed(1)}`; });
  d += ` H${Math.min(W, (until / end) * W).toFixed(1)}`;
  const last = points.at(-1);
  return (
    <figure className="risk">
      <figcaption><span>Risk</span><b>{last ? Math.round(last.r * 100) : 0}</b></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Risk ${last ? Math.round(last.r * 100) : 0} out of 100`}>
        {[CAREFUL, HANGUP].map((v) => <line key={v} x1="0" x2={W} y1={H - 2 - v * (H - 4)} y2={H - 2 - v * (H - 4)} />)}
        <path d={d} />
      </svg>
    </figure>
  );
}

function Trace({ runs }: { runs: Run[] }) {
  return (
    <div className="trace">
      <table>
        <thead><tr><th>Agent</th><th>Result</th><th>Time</th></tr></thead>
        <tbody>
          {runs.slice().reverse().map((r) => (
            <tr key={r.id} data-failed={r.failed || undefined}>
              <td>{r.agent}<small>{r.model}</small></td><td>{r.note}</td>
              <td>{r.ms === null ? "running" : r.ms < 1000 ? `${Math.round(r.ms)} ms` : `${(r.ms / 1000).toFixed(1)} s`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!runs.length && <p className="empty">Every agent call shows up here</p>}
    </div>
  );
}

export default function Page() {
  const call = useCall();
  const [lang, setLang] = useState<"auto" | "en" | "es">("auto");
  const [trace, setTrace] = useState(false);
  const [copied, setCopied] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const { status, level, lines, open } = call;
  const on = status === "live" || status === "starting";
  const idle = status === "loading" || status === "ready";

  useEffect(() => { scroll.current?.scrollTo({ top: scroll.current.scrollHeight }); }, [lines.length, open, trace]);
  useEffect(() => { document.title = on && level !== "quiet" ? WORD[level] : "Hangup"; }, [on, level]);

  const go = (src: Parameters<typeof call.start>[0]) => { setCopied(false); void call.start(src, lang); };
  const pick = (f?: File) => { if (f) go({ kind: "clip", url: URL.createObjectURL(f) }); };

  const r = call.report.data;
  const copy = async () => {
    if (!r) return;
    await navigator.clipboard.writeText([`Category: ${r.category}`, `Call started: ${call.startedAt}`, "", r.summary, "", "What was said", ...r.evidence.map((e) => `${clock(e.at)}  ${e.quote}`), "", "To add", ...r.missing].join("\n"));
    setCopied(true);
  };

  const word = status === "ended" ? (level === "quiet" ? "No red flags" : level === "careful" ? "Be careful" : "Scam signs") : WORD[level];

  return (
    <div className="app">
      <header>
        <button className="brand" onClick={call.reset} aria-label="Hangup, start over">
          <svg viewBox="0 0 32 20" aria-hidden="true"><path d="M2 12c8-8 20-8 28 0l-3.6 5-6.2-2v-4.2a18 18 0 0 0-8.4 0V15l-6.2 2z" /></svg>
          Hangup
        </button>
        <div className="tools">
          <div className="seg" role="radiogroup" aria-label="Call language">
            {([["auto", "Auto"], ["en", "English"], ["es", "Español"]] as const).map(([v, t]) => (
              <button key={v} role="radio" aria-checked={lang === v} disabled={on} onClick={() => setLang(v)}>{t}</button>
            ))}
          </div>
          {!idle && <button className="ghost" aria-pressed={trace} onClick={() => setTrace(!trace)}>Trace</button>}
        </div>
      </header>

      <main>
        <section className="verdict" data-level={idle ? "idle" : level} aria-live="assertive">
          {idle ? (
            <>
              <h1>Is this call a scam?</h1>
              <div className="start">
                {status === "loading" ? (
                  <div className="load">
                    <progress value={call.load} max={1} />
                    <span>{call.error || `Loading speech engine ${Math.round(call.load * 100)}%`}</span>
                  </div>
                ) : (
                  <button className="primary" onClick={() => go({ kind: "mic" })}><Icon d={ICON.mic} />Listen on speaker</button>
                )}
                <div className="pair">
                  <button disabled={status === "loading"} onClick={() => go({ kind: "tab" })}><Icon d={ICON.tab} />Browser tab</button>
                  <button disabled={status === "loading"} onClick={() => picker.current?.click()}><Icon d={ICON.file} />Recording</button>
                  <input ref={picker} type="file" accept="audio/*,video/mp4" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
                </div>
                {status === "ready" && call.error && <p className="fault" role="alert">{call.error}</p>}
              </div>
            </>
          ) : (
            <>
              <div>
                <h1 data-ended={status === "ended" || undefined}>{status === "starting" ? "Starting" : word}</h1>
                <RiskLine points={call.risk} until={call.heard} />
              </div>
              <ol className="tactics">
                {TACTICS.map((t) => {
                  const at = call.seen[t];
                  return <li key={t} data-on={at !== undefined || undefined}><span>{TACTIC_LABEL[t]}</span><time>{at !== undefined ? clock(at) : ""}</time></li>;
                })}
              </ol>
              <div className="row">
                {on ? <button className="primary" onClick={call.stop}><Icon d={ICON.stop} />End call</button>
                  : <button className="primary" onClick={call.reset}>New call</button>}
                {call.error && <p className="fault" role="alert">{call.error}</p>}
              </div>
            </>
          )}
        </section>

        {idle ? (
          <section className="samples">
            <h2>Try a sample call</h2>
            <ul>
              {SAMPLES.map((s) => (
                <li key={s.file}>
                  <button disabled={status === "loading"} onClick={() => go({ kind: "clip", url: `/samples/${s.file}.mp3` })}>
                    <Icon d={ICON.play} /><b>{s.name}</b><span>{s.lang}</span>
                  </button>
                </li>
              ))}
            </ul>
            <dl>
              <div><dt>Audio</dt><dd>Stays on this device</dd></div>
              <div><dt>Transcript</dt><dd>Goes to AI agents, long numbers hidden</dd></div>
              <div><dt>Speech model</dt><dd>32 MB per language</dd></div>
            </dl>
          </section>
        ) : (
          <>
            <section className="heard">
              <h2>Call <span>{call.lang === "es" ? "Español" : "English"}</span><span>{clock(call.heard)}</span></h2>
              {trace && <Trace runs={call.runs} />}
              <div className="lines" hidden={trace} ref={scroll} lang={call.lang}>
                {lines.map((l) => {
                  const t = call.marks[l.id] as Tactic | undefined;
                  return <p key={l.id} data-mark={t}><time>{clock(l.at)}</time><span>{t ? <mark>{l.text}</mark> : l.text}{t && <em>{TACTIC_LABEL[t]}</em>}</span></p>;
                })}
                {open && <p className="open"><time /><span>{open}</span></p>}
                {!lines.length && !open && <p className="empty">{status === "ended" ? "Nothing was heard" : "Waiting for speech"}</p>}
              </div>
            </section>

            <section className="help">
              {call.say && on && (
                <article className="say">
                  <h2>Say this</h2>
                  <p lang={call.lang}>{call.say.text}</p>
                  {call.trap && <><h3>Ask them</h3><p className="trap" lang={call.lang}>{call.trap}</p></>}
                </article>
              )}

              {status === "ended" && lines.length > 0 && level !== "quiet" && (
                <article className="report">
                  <h2>Report it</h2>
                  <div className="row">
                    <a className="button" href="https://reportfraud.ftc.gov" target="_blank" rel="noreferrer">FTC</a>
                    <a className="button" href="https://www.ic3.gov" target="_blank" rel="noreferrer">FBI IC3</a>
                    {call.report.state !== "done" && <button className="primary" disabled={call.report.state === "busy"} onClick={() => void call.draft()}>{call.report.state === "busy" ? "Drafting" : "Draft complaint"}</button>}
                  </div>
                  {call.report.error && <p className="fault">{call.report.error}</p>}
                  {r && (
                    <div className="draft">
                      <h3>{r.category}</h3>
                      <p>{r.summary}</p>
                      <ul>{r.evidence.map((e, i) => <li key={i}><time>{clock(e.at)}</time>{e.quote}</li>)}</ul>
                      <h3>You need to add</h3>
                      <ul className="missing">{r.missing.map((m) => <li key={m}>{m}</li>)}</ul>
                      <button className="primary" onClick={() => void copy()}>{copied ? "Copied" : "Copy complaint"}</button>
                    </div>
                  )}
                </article>
              )}

              {call.claims.state !== "idle" && (
                <article>
                  <h2>Claims checked</h2>
                  {call.claims.state === "busy" && <ul className="steps">{(call.claims.steps?.length ? call.claims.steps : ["Reading the call"]).map((s, i) => <li key={i}>{s}</li>)}</ul>}
                  {call.claims.state === "error" && <p className="fault">{call.claims.error} <button onClick={() => void call.retryClaims()}>Retry</button></p>}
                  {call.claims.data?.map((c) => (
                    <div className="claim" key={c.claim} data-v={c.verdict}>
                      <b>{c.verdict === "false" ? "False" : c.verdict === "true" ? "True" : "Unproven"}</b>
                      <div><p>{c.claim.replace(/\.$/, "")}</p><small>{c.why.replace(/\.$/, "")}{c.source && <> <a href={c.source} target="_blank" rel="noreferrer">{host(c.source)}</a></>}</small></div>
                    </div>
                  ))}
                </article>
              )}

              {call.posts.state !== "idle" && (
                <article>
                  <h2>Same scam on X</h2>
                  {call.posts.state === "busy" && <ul className="steps"><li>Searching the last 30 days</li></ul>}
                  {call.posts.state === "error" && <p className="fault">{call.posts.error} <button onClick={() => void call.retryPosts()}>Retry</button></p>}
                  {call.posts.data?.map((p) => (
                    <a className="post" key={p.url} href={p.url} target="_blank" rel="noreferrer"><b>{p.who}</b><span>{p.what.replace(/\.$/, "")}</span></a>
                  ))}
                  {call.posts.data && !call.posts.data.length && <p className="empty">No matching posts found</p>}
                </article>
              )}

              {!call.say && call.claims.state === "idle" && !(status === "ended" && level !== "quiet") && (
                <p className="empty">{status === "ended" ? "No agents were needed" : "Agents step in if the call turns suspicious"}</p>
              )}
            </section>
          </>
        )}
      </main>

      <footer>
        <span>Built by AI Anytime <i aria-label="love">❤️</i></span>
        {!idle && call.speed > 0 && <span>TinyASR {Math.round(call.speed)}x real time, {call.threads} threads</span>}
        <span>Signals, not proof</span>
      </footer>
    </div>
  );
}
