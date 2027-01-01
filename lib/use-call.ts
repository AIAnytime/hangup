"use client";
import { useCallback, useEffect, useReducer, useRef } from "react";
import { openAudio, type Source, type Tap } from "./audio";
import { INSTANT, SEEN, TACTICS, noSignals, redact, type Level, type Line, type Signals, type Tactic } from "./policy";

export type Claim = { claim: string; verdict: "false" | "true" | "unproven"; why: string; source: string };
export type Post = { who: string; what: string; url: string };
export type Report = { category: string; summary: string; evidence: { at: number; quote: string }[]; missing: string[] };
export type Run = { id: number; agent: string; model: string; ms: number | null; note: string; failed?: boolean };
export type Status = "loading" | "ready" | "starting" | "live" | "ended";
type Work<T> = { state: "idle" | "busy" | "done" | "error"; data?: T; steps?: string[]; error?: string };

type State = {
  status: Status; error: string; load: number; threads: number; speed: number; heard: number;
  lang: "en" | "es"; langSure: boolean; lines: Line[]; open: string;
  level: Level; risk: { at: number; r: number }[]; seen: Partial<Record<Tactic, number>>; marks: Record<number, Tactic>;
  say: { text: string; by: "rule" | "coach" } | null; trap: string;
  claims: Work<Claim[]>; posts: Work<Post[]>; report: Work<Report>; runs: Run[]; startedAt: string;
};
const blank = {
  error: "", speed: 0, heard: 0, lines: [], open: "", level: "quiet" as Level, risk: [], seen: {}, marks: {}, say: null, trap: "",
  claims: { state: "idle" as const }, posts: { state: "idle" as const }, report: { state: "idle" as const }, runs: [], startedAt: "", langSure: false,
};
const initial: State = { ...blank, status: "loading", load: 0, threads: 1, lang: "en" };
const reduce = (s: State, p: Partial<State> | ((s: State) => Partial<State>)): State => ({ ...s, ...(typeof p === "function" ? p(s) : p) });

type Word = { text: string; start: number; end: number; join?: boolean };
const join = (ws: Word[]) => ws.map((w, i) => (i && !w.join ? " " : "") + w.text).join("").trim();
const RANK: Record<Level, number> = { quiet: 0, careful: 1, hangup: 2 };

async function post<T>(path: string, body: unknown, signal: AbortSignal): Promise<T> {
  const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `Request failed (${r.status})`);
  return d;
}

export function useCall() {
  const [s, set] = useReducer(reduce, initial);
  const worker = useRef<Worker | null>(null);
  const tap = useRef<Tap | null>(null);
  const abort = useRef(new AbortController());
  // Live values the audio and agent callbacks read. React state is only for drawing.
  const c = useRef({ lines: [] as Line[], words: [] as Word[], next: 0, judged: 0, judging: false, lang: "en" as "en" | "es", level: "quiet" as Level, seen: {} as Partial<Record<Tactic, number>>, searched: false, radar: false, coachFor: 0, coaching: false, over: true, run: 0, epoch: 0 });

  const log = useCallback((agent: string, model: string, note: string) => {
    const id = ++c.current.run;
    set((p) => ({ runs: [...p.runs, { id, agent, model, ms: null, note }] }));
    return (ms: number, note2?: string, failed?: boolean) => set((p) => ({ runs: p.runs.map((r) => (r.id === id ? { ...r, ms, note: note2 ?? r.note, failed } : r)) }));
  }, []);

  const coach = useCallback(async () => {
    const k = c.current, signal = abort.current.signal;
    const tactics = Object.keys(k.seen) as Tactic[];
    if (k.coaching || tactics.length <= k.coachFor) return;
    k.coaching = true; k.coachFor = tactics.length;
    const t = performance.now(), done = log("Coach", "GPT 6 Luna", "writing a reply");
    try {
      const r = await post<{ say: string | null; trap: string | null }>("/api/coach", { lines: k.lines, lang: k.lang, tactics }, signal);
      done(performance.now() - t, r.say ? "reply cleared by Jev" : "reply blocked by Jev");
      // If more tactics arrived meanwhile, a newer reply is already on its way.
      set((p) => ({ say: r.say ? { text: r.say, by: "coach" } : p.say, trap: r.trap ?? p.trap }));
    } catch (e) { if (!signal.aborted) done(performance.now() - t, (e as Error).message, true); }
    if (signal.aborted) return;
    k.coaching = false;
    if (Object.keys(k.seen).length > k.coachFor) void coach();
  }, [log]);

  const investigate = useCallback(async () => {
    const signal = abort.current.signal, t = performance.now(), done = log("Investigator", "Claude Opus 5.6", "checking claims");
    set({ claims: { state: "busy", steps: [] } });
    try {
      const r = await fetch("/api/investigate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lines: c.current.lines }), signal });
      if (!r.ok || !r.body) throw new Error((await r.json().catch(() => ({}))).error || "Investigator failed");
      const rd = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "", finished = false;
      for (;;) {
        const { value, done: end } = await rd.read();
        if (end) break;
        buf += value;
        const parts = buf.split("\n");
        buf = parts.pop()!;
        for (const line of parts) {
          const m = JSON.parse(line);
          if (m.error) throw new Error(m.error);
          if (m.step) set((p) => ({ claims: { ...p.claims, steps: [...(p.claims.steps ?? []), `${m.step}: ${m.detail}`] } }));
          if (m.claims) { finished = true; set((p) => ({ claims: { ...p.claims, state: "done", data: m.claims } })); done(performance.now() - t, `${m.claims.length} claims checked`); }
        }
      }
      if (!finished) throw new Error("Investigator stopped early");
    } catch (e) { if (!signal.aborted) { set({ claims: { state: "error", error: (e as Error).message } }); done(performance.now() - t, (e as Error).message, true); } }
  }, [log]);

  const radar = useCallback(async () => {
    const signal = abort.current.signal, t = performance.now(), done = log("Radar", "Grok 4.7", "searching X");
    set({ posts: { state: "busy" } });
    try {
      const r = await post<{ posts: Post[] }>("/api/radar", { lines: c.current.lines }, signal);
      set({ posts: { state: "done", data: r.posts } });
      done(performance.now() - t, `${r.posts.length} matching posts`);
    } catch (e) { if (!signal.aborted) { set({ posts: { state: "error", error: (e as Error).message } }); done(performance.now() - t, (e as Error).message, true); } }
  }, [log]);

  const judge = useCallback(async () => {
    const k = c.current, signal = abort.current.signal;
    if (k.judging || k.judged >= k.lines.length) return;
    k.judging = true;
    const epoch = k.epoch;
    const lines = k.lines.slice(), fresh = lines.slice(k.judged).slice(-12).map((l) => l.id), t = performance.now();
    const done = log("Judge", "Jev", `${fresh.length} new ${fresh.length === 1 ? "line" : "lines"}`);
    let ok = true;
    try {
      const r = await post<{ signals: Signals; risk: number; level: Level; marks: Record<number, Tactic | "none"> }>("/api/judge", { lines, fresh }, signal);
      if (signal.aborted) return;
      // The language switched while Jev was reading: those lines no longer exist.
      if (k.epoch !== epoch) { done(performance.now() - t, "language changed"); return; }
      k.judged = lines.length;
      done(performance.now() - t, `risk ${Math.round(r.risk * 100)}`);
      const at = lines[lines.length - 1].at;
      const added = TACTICS.filter((x) => r.signals[x] >= SEEN && k.seen[x] === undefined);
      k.seen = { ...k.seen, ...Object.fromEntries(added.map((x) => [x, at])) };
      // The warning can rise during a call but never falls back.
      if (RANK[r.level] > RANK[k.level]) k.level = r.level;
      const marks = Object.fromEntries(Object.entries(r.marks).filter(([, v]) => v !== "none")) as Record<number, Tactic>;
      const top = TACTICS.filter((x) => added.includes(x)).at(-1);
      set((p) => ({
        level: k.level, seen: k.seen, marks: { ...p.marks, ...marks }, risk: [...p.risk, { at, r: r.risk }],
        say: k.level !== "quiet" && top && p.say?.by !== "coach" ? { text: INSTANT[k.lang][top], by: "rule" } : p.say,
      }));
      if (k.level !== "quiet") {
        void coach();
        if (!k.radar) { k.radar = true; void radar(); }
        // Checked too early there is nothing checkable yet, so wait for a clear signal, a long call or the end of it.
        if (!k.searched && (k.level === "hangup" || at > 60 || k.over)) { k.searched = true; void investigate(); }
      }
    } catch (e) {
      ok = false;
      if (!signal.aborted) { done(performance.now() - t, (e as Error).message, true); set({ error: `Risk check failed: ${(e as Error).message}` }); }
    } finally {
      if (!signal.aborted) {
        k.judging = false;
        if (k.judged < k.lines.length) setTimeout(() => { if (!signal.aborted) void judge(); }, ok ? 0 : 2500);
      }
    }
  }, [coach, investigate, log, radar]);

  // Final words become lines: one sentence each, with long numbers removed before anything is stored or sent.
  const addWords = useCallback((words: Word[], flush: boolean) => {
    const k = c.current;
    k.words.push(...words.filter((w) => w.text.trim()));
    let from = 0;
    const fresh: Line[] = [];
    const cut = (to: number) => {
      const ws = k.words.slice(from, to);
      from = to;
      const text = redact(join(ws));
      if (text) fresh.push({ id: k.next++, text, at: ws[0].start });
    };
    k.words.forEach((w, i) => { if (/[.?!।]$/.test(w.text) && !/\.\.\.$/.test(w.text) && (i - from >= 2 || i === k.words.length - 1)) cut(i + 1); });
    if (from < k.words.length && (flush || k.words[k.words.length - 1].end - k.words[from].start > 9)) cut(k.words.length);
    k.words = k.words.slice(from);
    if (!fresh.length) return;
    k.lines = [...k.lines, ...fresh];
    set({ lines: k.lines });
    void judge();
  }, [judge]);

  const wrapUp = useCallback(() => {
    const k = c.current;
    if (k.level !== "quiet" && !k.searched && !k.judging) { k.searched = true; void investigate(); }
  }, [investigate]);

  const handlers = useRef({ addWords, wrapUp });
  useEffect(() => { handlers.current = { addWords, wrapUp }; }, [addWords, wrapUp]);

  useEffect(() => {
    const w = new Worker("/engine/asr.js");
    worker.current = w;
    w.onmessage = ({ data: m }) => {
      const k = c.current;
      if (m.type === "progress") set({ load: m.total ? Math.min(0.99, m.done / m.total) : 0 });
      else if (m.type === "ready") set({ status: "ready", load: 1, threads: m.threads });
      else if (m.type === "speed") set({ speed: m.x, heard: m.heard });
      else if (m.type === "language") { k.lang = m.lang; set({ lang: m.lang, langSure: m.sure }); if (m.sure && m.p) localStorage.setItem("hangup.lang", m.lang); }
      else if (m.type === "events") {
        if (m.reset) { k.lines = []; k.words = []; k.judged = 0; k.epoch++; set({ lines: [], open: "", marks: {} }); }
        for (const e of m.ev) {
          if (e.type === "commit") { set({ open: "" }); handlers.current.addWords(e.words, false); }
          else if (e.type === "partial") set({ open: redact(join([...k.words, ...e.open, ...e.tail])) });
        }
      } else if (m.type === "stopped") { handlers.current.addWords([], true); set({ status: "ended", open: "" }); handlers.current.wrapUp(); }
      else if (m.type === "error") set((p) => ({ error: m.text, status: p.status === "loading" ? "loading" : "ready" }));
    };
    w.onerror = () => set({ error: "The speech engine could not start" });
    w.postMessage({ type: "load" });
    return () => { w.terminate(); tap.current?.stop(); abort.current.abort(); };
  }, []);

  const stop = useCallback(() => {
    if (c.current.over) return;
    c.current.over = true;
    tap.current?.stop(); tap.current = null;
    worker.current?.postMessage({ type: "stop" });
  }, []);

  const start = useCallback(async (src: Source, lang: "auto" | "en" | "es") => {
    abort.current.abort();
    abort.current = new AbortController();
    const last = localStorage.getItem("hangup.lang") === "es" ? "es" : "en";
    const first = lang === "auto" ? last : lang;
    Object.assign(c.current, { lines: [], words: [], next: 0, judged: 0, judging: false, lang: first, level: "quiet", seen: {}, searched: false, radar: false, coachFor: 0, coaching: false, over: false });
    set({ ...blank, status: "starting", lang: first, startedAt: new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) });
    worker.current?.postMessage({ type: "start", lang, last });
    try {
      tap.current = await openAudio(src, (pcm) => worker.current?.postMessage({ type: "audio", pcm }, [pcm.buffer]), stop);
      set({ status: "live" });
    } catch (e) { c.current.over = true; set({ status: "ready", error: (e as Error).message }); }
  }, [stop]);

  const reset = useCallback(() => { abort.current.abort(); c.current.over = true; tap.current?.stop(); set({ ...blank, status: "ready" }); }, []);

  const report = useCallback(async () => {
    const signal = abort.current.signal, t = performance.now(), done = log("Reporter", "Claude Opus 5.6", "drafting complaint");
    set({ report: { state: "busy" } });
    try {
      const r = await post<Report>("/api/report", { lines: c.current.lines, lang: c.current.lang, started: s.startedAt }, signal);
      set({ report: { state: "done", data: r } });
      done(performance.now() - t, "draft ready");
    } catch (e) { if (!signal.aborted) { set({ report: { state: "error", error: (e as Error).message } }); done(performance.now() - t, (e as Error).message, true); } }
  }, [log, s.startedAt]);

  return { ...s, start, stop, reset, draft: report, retryClaims: investigate, retryPosts: radar };
}
