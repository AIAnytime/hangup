// TinyASR, Silero VAD and TinyLID in one worker. Audio comes in, words go out, nothing touches the network after loading.
// Threading and memory handling adapted from the TinyASR web demo (Apache-2.0, github.com/dkaraush/tinyasr).
const HF = "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/";
const MODEL = { en: "en-ru-uk.tzf.gz", es: "en-es-it-pt.tzf.gz" };
const BEAM = 4;
// Biasing towards words these calls use. The community found scores above 2 corrupt the text, so this stays at 1.5.
const CONTEXT = {
  en: "Social Security Administration, Medicare, IRS, FBI, Zelle, Bitcoin, gift card, AnyDesk, federal warrant, routing number",
  es: "Seguro Social, Medicare, IRS, FBI, Zelle, Bitcoin, tarjeta de regalo, departamento de fraude, sucursal, código",
};
// Language ID is unreliable on the first seconds, so the shorter the speech the surer it has to be.
const CHECKS = [[1, 0.85], [2, 0.75], [5, 0.6], [10, 0.6], [20, 0.6]];
const SPIN = 2000;

let x, MEM, ctl, H = 0, runTask, vad, lid = 0;
const models = {};
let S = 0, lang = "en", auto = false, step = 0, kept = [], keptN = 0, heard = 0, spent = 0, confirmed = false;

const mem = () => new Uint8Array(MEM.buffer);
function str(p) { if (!p) return null; const m = mem(); let e = p; while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)); }
function put(b) { const p = x.tinyasr_alloc(b.length); mem().set(b, p); return [p, b.length]; }
const cstr = (s) => put(new TextEncoder().encode(s + "\0"));
const free = ([p, n]) => x.tinyasr_dealloc(p, n);
function withPcm(a, f) {
  const p = x.tinyasr_alloc(a.length * 4);
  new Float32Array(MEM.buffer, p, a.length).set(a);
  try { return f(p); } finally { x.tinyasr_dealloc(p, a.length * 4); }
}
function withErr(f) {
  const err = x.tinyasr_alloc(512);
  mem()[err] = 0;
  const r = f(err), e = str(err);
  x.tinyasr_dealloc(err, 512);
  if (!r) throw new Error(e || "TinyASR failed");
  return r;
}

function parallel_for(n, task, ctx) {
  ctl[1] = n; ctl[4] = task; ctl[5] = ctx;
  Atomics.store(ctl, 2, 0); Atomics.store(ctl, 3, 0);
  Atomics.add(ctl, 0, 1); Atomics.notify(ctl, 0);
  for (;;) { const i = Atomics.add(ctl, 2, 1); if (i >= n) break; runTask(task, ctx, i); }
  for (let k = 0, done; (done = Atomics.load(ctl, 3)) < H; k++) if (k > SPIN) Atomics.wait(ctl, 3, done, 1);
}

async function wasm(name) {
  for (const f of [`${name}-relaxed.wasm`, `${name}.wasm`]) {
    const r = await fetch(f);
    if (!r.ok) continue;
    const b = await r.arrayBuffer();
    if (WebAssembly.validate(b)) return b;
  }
  throw new Error("This browser cannot run TinyASR");
}

async function boot() {
  const now = () => performance.now() / 1000;
  const threads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  if (threads > 1) {
    const helpers = [];
    try {
      const mod = new WebAssembly.Module(await wasm("tinyasr-mt"));
      MEM = new WebAssembly.Memory({ initial: 1024, maximum: 16384, shared: true });
      ctl = new Int32Array(new SharedArrayBuffer(64));
      const ex = new WebAssembly.Instance(mod, { env: { memory: MEM, now, parallel_for } }).exports;
      runTask = ex.tinyasr_web_task;
      const STACK = 1 << 20;
      await Promise.all(Array.from({ length: threads - 1 }, () => new Promise((ok, no) => {
        const w = new Worker("helper.js");
        helpers.push(w);
        w.onmessage = ok; w.onerror = no;
        setTimeout(() => no(new Error("helper timed out")), 10000);
        w.postMessage({ mod, memory: MEM, ctl, top: ex.tinyasr_alloc(STACK) + STACK, tls: ex.tinyasr_alloc(ex.__tls_size.value), spin: SPIN });
      })));
      H = helpers.length; x = ex;
      return;
    } catch (e) { helpers.forEach((w) => w.terminate()); H = 0; console.warn("TinyASR on one thread", e); }
  }
  x = new WebAssembly.Instance(new WebAssembly.Module(await wasm("tinyasr")), { env: { now } }).exports;
  MEM = x.memory;
}

const progress = {};
async function download(file) {
  let r = await fetch(`/models/${file}`);
  if (!r.ok) r = await fetch(HF + file);
  if (!r.ok) throw new Error(`${file} did not download (${r.status})`);
  progress[file] = [0, +r.headers.get("content-length") || 0];
  const rd = r.body.getReader(), parts = [];
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    parts.push(value);
    progress[file][0] += value.length;
    const all = Object.values(progress);
    postMessage({ type: "progress", done: all.reduce((a, p) => a + p[0], 0), total: all.reduce((a, p) => a + p[1], 0) });
  }
  const b = new Uint8Array(await new Blob(parts).arrayBuffer());
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b;
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}

function loadModel(l, bytes) {
  const a = put(bytes), v = put(vad);
  const m = withErr((err) => x.tinyasr_load(a[0], a[1], v[0], v[1], err, 512));
  free(a); free(v);
  if (H) x.tinyasr_set_parallel_for(m, x.tinyasr_web_parallel_for(), 0, H + 1);
  models[l] = m;
}

function open(l) {
  if (S) { x.tinyasr_session_free(S); S = 0; }
  lang = l;
  const c = cstr(l), t = cstr(CONTEXT[l]);
  S = withErr((err) => x.tinyasr_session_new(models[l], c[0], x.tinyasr_clock(), BEAM, 0, err, 512));
  x.tinyasr_session_set_context(S, t[0], 0, 0, 1.5);
  free(c); free(t);
}
const push = (pcm) => JSON.parse(str(withPcm(pcm, (p) => x.tinyasr_session_push(S, p, pcm.length))));

function speechLang(pcm) {
  const c = cstr("en,es"), out = x.tinyasr_alloc(32), p = x.tinyasr_alloc(4);
  const ok = withPcm(pcm, (a) => x.tinylid_detect(lid, a, pcm.length, c[0], out, 32, p));
  const r = ok === 1 ? { lang: str(out), p: new Float32Array(MEM.buffer, p, 1)[0] } : null;
  free(c); x.tinyasr_dealloc(out, 32); x.tinyasr_dealloc(p, 4);
  return r;
}
function all() { const a = new Float32Array(keptN); let k = 0; for (const c of kept) { a.set(c, k); k += c.length; } return a; }

function checkLanguage() {
  if (!auto || step >= CHECKS.length || keptN < CHECKS[step][0] * 16000) return;
  const [, need] = CHECKS[step++];
  const r = speechLang(all());
  if (!r) { step--; kept.length > 500 && (auto = false); return; }
  const sure = r.p >= (confirmed && r.lang !== lang ? 0.8 : need);
  postMessage({ type: "language", lang: sure ? r.lang : lang, p: r.p, sure });
  if (!sure) return;
  confirmed = true;
  if (r.lang !== lang) {
    // Wrong guess so far: hear the whole call again in the right language.
    open(r.lang);
    postMessage({ type: "events", reset: true, ev: push(all()) });
  }
}

let waiting = 0;
self.onmessage = async ({ data: m }) => {
  try {
    if (m.type === "load") {
      const files = Promise.all(["silero_vad.onnx.gz", "tinylid.bin.gz", MODEL.en, MODEL.es].map(download));
      files.catch(() => {});
      await boot();
      const [v, l, en, es] = await files;
      vad = v;
      const t = performance.now();
      const lb = put(l), vb = put(vad);
      lid = x.tinylid_load(lb[0], lb[1]);
      x.tinylid_set_vad(lid, vb[0], vb[1]);
      if (H) x.tinylid_set_parallel_for(lid, x.tinyasr_web_parallel_for(), 0, H + 1);
      free(lb); free(vb);
      loadModel("en", en); loadModel("es", es);
      postMessage({ type: "ready", threads: H + 1, ms: Math.round(performance.now() - t) });
    } else if (m.type === "start") {
      auto = m.lang === "auto"; step = 0; kept = []; keptN = 0; heard = 0; spent = 0; confirmed = false;
      open(auto ? m.last || "en" : m.lang);
      postMessage({ type: "language", lang, p: 0, sure: !auto });
    } else if (m.type === "audio" && S) {
      const t = performance.now();
      if (auto && keptN < 21 * 16000) { kept.push(m.pcm); keptN += m.pcm.length; } else kept = [];
      const ev = push(m.pcm);
      heard += m.pcm.length / 16000;
      if (ev.length) postMessage({ type: "events", ev });
      checkLanguage();
      spent += (performance.now() - t) / 1000;
      if (heard - waiting > 1 || heard < waiting) { waiting = heard; postMessage({ type: "speed", x: heard / Math.max(spent, 0.001), heard }); }
    } else if (m.type === "stop") {
      if (S) { postMessage({ type: "events", ev: JSON.parse(str(x.tinyasr_session_finish(S))) }); x.tinyasr_session_free(S); S = 0; }
      kept = [];
      postMessage({ type: "stopped" });
    }
  } catch (e) { postMessage({ type: "error", text: String(e?.message || e) }); }
};
