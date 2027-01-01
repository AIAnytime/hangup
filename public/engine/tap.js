// Downmixes to mono 16 kHz and hands over 100 ms pieces.
registerProcessor("tap", class extends AudioWorkletProcessor {
  constructor() { super(); this.r = sampleRate / 16000; this.t = 0; this.p = 0; this.q = 0; this.o = []; }
  process([input]) {
    if (!input.length) return true;
    const n = input[0].length, c = new Float32Array(n);
    for (const ch of input) for (let i = 0; i < n; i++) c[i] += ch[i] / input.length;
    const r = this.r, x = new Float32Array(n);
    for (let j = 0; j < n; j++) { const a = j > 0 ? c[j - 1] : this.p, d = j + 1 < n ? c[j + 1] : c[j]; x[j] = r >= 2 ? (a + c[j] + d) / 3 : c[j]; }
    let t = this.t;
    while (t < n - 1) { const k = Math.floor(t), f = t - k, a = k < 0 ? this.q : x[k]; this.o.push(a + (x[k + 1] - a) * f); t += r; }
    this.t = t - n; this.p = c[n - 1]; this.q = x[n - 1];
    if (this.o.length >= 1600) { const o = Float32Array.from(this.o); this.o = []; this.port.postMessage(o, [o.buffer]); }
    return true;
  }
});
