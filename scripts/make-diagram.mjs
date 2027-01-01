// One description, two files: an SVG for slides and a diagrams.net file to edit.
import { writeFileSync } from "node:fs";
const INK = "#15171c", SOFT = "#565b66", AMBER = "#ffbf2e", RED = "#d9230f", BLUE = "#1f4fd8";
// id, x, y, w, h, title, lines, fill
const zones = [
  ["browser", 40, 120, 860, 850, "Browser on the user's device"],
  ["server", 1000, 120, 400, 850, "Next.js server, holds the API keys"],
  ["external", 1500, 120, 380, 850, "Model and data providers"],
];
const boxes = [
  ["mic", 70, 200, 170, 84, "Microphone", ["Call on speaker"]],
  ["tab", 70, 308, 170, 84, "Browser tab", ["Web calls"]],
  ["rec", 70, 416, 170, 84, "Recording", ["Audio file"]],
  ["worklet", 290, 200, 150, 300, "AudioWorklet", ["Mono, 16 kHz", "100 ms chunks"]],
  ["models", 70, 540, 370, 76, "Model files", ["Hugging Face, 32 MB per language"]],
  ["worker", 490, 180, 200, 436, "Web Worker", [], "#eef0f4"],
  ["vad", 510, 226, 160, 84, "Silero VAD", ["Finds speech"]],
  ["lid", 510, 330, 160, 84, "TinyLID", ["English or Spanish"]],
  ["asr", 510, 434, 160, 160, "TinyASR", ["INT4 Zipformer", "WebAssembly", "4 threads"], AMBER],
  ["redact", 490, 680, 200, 90, "Line builder", ["Hides long numbers"]],
  ["orch", 740, 180, 130, 750, "Orchestrator", ["Starts agents", "by risk level"], INK],
  ["ui", 70, 830, 620, 100, "Call screen", ["Verdict, tactics, transcript, reply, claims, complaint"]],
  ["judge", 1030, 180, 340, 130, "Judge and policy", ["8 yes or no questions, tagged lines", "Plain code sets the risk level"], AMBER],
  ["coach", 1030, 350, 340, 100, "Coach", ["What to say, what to ask"]],
  ["inv", 1030, 490, 340, 170, "Investigator", ["Tool loop, max 6 turns", "Keeps links it really opened"]],
  ["radar", 1030, 700, 340, 90, "Radar", ["Same scam, last 30 days"]],
  ["report", 1030, 830, 340, 100, "Reporter", ["Complaint draft after the call"]],
  ["jev", 1530, 180, 320, 130, "Jev", ["Decision model", "About 300 ms per check"], AMBER],
  ["oai", 1530, 350, 320, 100, "OpenAI GPT 6 Luna", ["Structured output"]],
  ["claude", 1530, 490, 320, 76, "Claude Opus 5.6", ["Web search tool"]],
  ["lurk", 1530, 584, 320, 76, "Lurk", ["Live Reddit search"]],
  ["grok", 1530, 700, 320, 90, "Grok 4.7", ["X search tool"]],
  ["claude2", 1530, 830, 320, 100, "Claude Opus 5.6", ["Structured output"]],
];
// from, to, points, label, [label x, y], style
const edges = [
  ["mic", "worklet", [[240, 242], [290, 242]]], ["tab", "worklet", [[240, 350], [290, 350]]], ["rec", "worklet", [[240, 458], [290, 458]]],
  ["worklet", "worker", [[440, 350], [490, 350]], "PCM", [465, 338]],
  ["models", "worker", [[440, 578], [490, 578]]],
  ["asr", "redact", [[590, 594], [590, 680]], "Words, times", [600, 652], "start"],
  ["redact", "orch", [[690, 725], [740, 725]]],
  ["orch", "ui", [[740, 880], [690, 880]]],
  ["orch", "judge", [[870, 245], [1030, 245]], "Text", [950, 233], "both"],
  ["orch", "coach", [[870, 400], [1030, 400]], "Careful", [950, 388], "both"],
  ["orch", "inv", [[870, 575], [1030, 575]], "Hang up", [950, 563], "both"],
  ["orch", "radar", [[870, 745], [1030, 745]], "Careful", [950, 733], "both"],
  ["orch", "report", [[870, 880], [1030, 880]], "On request", [950, 868], "both"],
  ["judge", "jev", [[1370, 225], [1530, 225]], "HTTPS", [1450, 213], "both"],
  ["coach", "oai", [[1370, 420], [1530, 420]], "HTTPS", [1450, 440], "both"],
  ["coach", "jev", [[1370, 375], [1450, 375], [1450, 285], [1530, 285]], "Check", [1460, 335], "guard"],
  ["inv", "claude", [[1370, 528], [1530, 528]], "HTTPS", [1450, 516], "both"],
  ["inv", "lurk", [[1370, 622], [1530, 622]], "MCP", [1450, 610], "both"],
  ["radar", "grok", [[1370, 745], [1530, 745]], "HTTPS", [1450, 733], "both"],
  ["report", "claude2", [[1370, 880], [1530, 880]], "HTTPS", [1450, 868], "both"],
];
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const F = `font-family="Geist, 'Helvetica Neue', Arial, sans-serif"`;
let o = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" ${F}><defs>${[["a", INK], ["g", RED]].map(([i, c]) => `<marker id="${i}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${c}"/></marker>`).join("")}</defs><rect width="1920" height="1080" fill="#f1f2f5"/><text x="40" y="66" font-size="36" font-weight="700" letter-spacing="-1" fill="${INK}">Hangup solution architecture</text>`;
for (const [, x, y, w, h, t] of zones) o += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="#fff" stroke="${SOFT}" stroke-width="1.5" stroke-dasharray="7 6"/><text x="${x + 30}" y="${y + 36}" font-size="19" font-weight="600" fill="${SOFT}">${esc(t)}</text>`;
for (const [id, x, y, w, h, t, ls, fill = "#fff"] of boxes) {
  const dark = fill === INK, c = dark ? "#fff" : INK, top = id === "worker";
  o += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${fill}" stroke="${INK}" stroke-width="${top ? 1 : 1.75}"/>`;
  const mid = top ? y + 30 : y + h / 2 - (ls.length * 21) / 2 + 7;
  o += `<text x="${x + w / 2}" y="${mid}" text-anchor="middle" font-size="${w < 160 ? 18 : 20}" font-weight="600" fill="${c}">${esc(t)}</text>`;
  ls.forEach((l, i) => { o += `<text x="${x + w / 2}" y="${mid + 24 + i * 21}" text-anchor="middle" font-size="16" fill="${dark ? "#d6d9e0" : fill === AMBER ? INK : SOFT}">${esc(l)}</text>`; });
}
for (const [, , p, label, at, style] of edges) {
  const guard = style === "guard", c = guard ? RED : INK, m = guard ? "g" : "a";
  o += `<path d="M${p.map((q) => q.join(" ")).join("L")}" fill="none" stroke="${c}" stroke-width="2" ${guard ? 'stroke-dasharray="6 5"' : ""} marker-end="url(#${m})" ${style === "both" ? `marker-start="url(#${m})"` : ""}/>`;
  if (label) o += `<text x="${at[0]}" y="${at[1]}" text-anchor="${style === "start" || guard ? "start" : "middle"}" font-size="15" font-weight="500" fill="${guard ? RED : SOFT}">${esc(label)}</text>`;
}
o += `<g font-size="17" fill="${SOFT}"><path d="M40 1022H90" stroke="${INK}" stroke-width="2" marker-end="url(#a)"/><text x="104" y="1028">Data flow</text><path d="M220 1022H270" stroke="${RED}" stroke-width="2" stroke-dasharray="6 5" marker-end="url(#g)"/><text x="284" y="1028">Safety check</text><rect x="420" y="1010" width="44" height="24" rx="6" fill="none" stroke="${SOFT}" stroke-dasharray="5 4"/><text x="476" y="1028">Trust boundary</text><rect x="636" y="1010" width="44" height="24" rx="6" fill="${AMBER}" stroke="${INK}"/><text x="692" y="1028">Decision path</text><text x="1880" y="1028" text-anchor="end" font-weight="600" fill="${INK}">Raw audio never crosses the first boundary</text></g></svg>`;
writeFileSync("architecture/solution-architecture.svg", o);

const cell = (id, v, s, x, y, w, h) => `<mxCell id="${id}" value="${v}" style="${s}" vertex="1" parent="1"><mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry"/></mxCell>`;
let d = zones.map(([id, x, y, w, h, t]) => cell(id, esc(t), `rounded=1;arcSize=3;dashed=1;verticalAlign=top;spacingTop=10;fontStyle=1;fontSize=18;fillColor=#ffffff;strokeColor=${SOFT};fontColor=${SOFT};`, x, y, w, h)).join("");
d += boxes.map(([id, x, y, w, h, t, ls, f = "#ffffff"]) => cell(id, esc(`<b>${t}</b>${ls.map((l) => `<br>${l}`).join("")}`), `rounded=1;arcSize=10;html=1;whiteSpace=wrap;fontSize=16;${id === "worker" ? "verticalAlign=top;" : ""}fillColor=${f};strokeColor=${INK};fontColor=${f === INK ? "#ffffff" : INK};`, x, y, w, h)).join("");
d += edges.map(([a, b, p, l = "", , s], i) => {
  const at = (id, [px, py]) => { const q = boxes.find((z) => z[0] === id); return [((px - q[1]) / q[3]).toFixed(3), ((py - q[2]) / q[4]).toFixed(3)]; };
  const [ex, ey] = at(a, p[0]), [nx, ny] = at(b, p.at(-1));
  const pts = p.slice(1, -1).map(([x, y]) => `<mxPoint x="${x}" y="${y}"/>`).join("");
  return `<mxCell id="e${i}" value="${esc(l)}" style="edgeStyle=orthogonalEdgeStyle;rounded=0;fontSize=14;strokeWidth=2;exitX=${ex};exitY=${ey};entryX=${nx};entryY=${ny};${s === "both" ? "startArrow=classic;" : ""}${s === "guard" ? `dashed=1;strokeColor=${RED};fontColor=${RED};` : `strokeColor=${INK};`}" edge="1" parent="1" source="${a}" target="${b}"><mxGeometry relative="1" as="geometry">${pts ? `<Array as="points">${pts}</Array>` : ""}</mxGeometry></mxCell>`;
}).join("");
writeFileSync("architecture/solution-architecture.drawio", `<mxfile><diagram name="Hangup"><mxGraphModel page="1" pageWidth="1920" pageHeight="1080" background="#f1f2f5"><root><mxCell id="0"/><mxCell id="1" parent="0"/>${d}</root></mxGraphModel></diagram></mxfile>`);
