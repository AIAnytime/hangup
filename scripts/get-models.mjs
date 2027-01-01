// Fetches the TinyASR files the app needs into public/models. The app also falls back to Hugging Face on its own.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
const base = "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/";
mkdirSync("public/models", { recursive: true });
await Promise.all(["en-ru-uk.tzf.gz", "en-es-it-pt.tzf.gz", "silero_vad.onnx.gz", "tinylid.bin.gz"].map(async (f) => {
  const to = `public/models/${f}`;
  if (existsSync(to)) return console.log(f, "already here");
  const r = await fetch(base + f);
  if (!r.ok) throw new Error(`${f} ${r.status}`);
  writeFileSync(to, Buffer.from(await r.arrayBuffer()));
  console.log(f, "done");
}));
