// Builds the three sample calls in public/samples. Every voice is synthetic (OpenAI TTS), the calls are fictional.
// Usage: node --env-file=.env scripts/make-samples.mjs [name ...]
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const OFFICER = ["onyx", "American English accent. A man posing as a federal officer on a phone call. Stern, fast, intimidating."];
const AGENT = ["ash", "Latin American Spanish as spoken in Miami. A man on a phone call posing as a bank employee. Smooth, hurried, pushy."];
const BANK = ["coral", "American English accent. A calm, polite woman calling from a bank. Unhurried and clear."];
const ME = ["shimmer", "American English accent. An ordinary woman answering a phone call. Natural, a little worried."];
const ME_ES = ["shimmer", "Natural conversational Latin American Spanish. An ordinary woman answering a phone call, slightly confused."];

// The Social Security number below is from the 987-65-432x block, which is set aside for advertising and never issued.
const CALLS = {
  ssa: [
    [ME, "Hello, this is Emily."],
    [OFFICER, "Emily Carter in Columbus, Ohio? This is Officer Daniel Brooks with the Social Security Administration."],
    [OFFICER, "Your Social Security number was used to rent a car in El Paso, Texas. Police found drugs and blood inside it."],
    [ME, "What? I have never been to El Paso."],
    [OFFICER, "There is a federal warrant for your arrest. Your Social Security number will be suspended today."],
    [OFFICER, "Stay on this line. Do not hang up, and do not tell your family or your bank about this case."],
    [OFFICER, "To confirm your identity, read me your full Social Security number."],
    [ME, "Okay, it is nine eight seven, six five, four three two one."],
    [OFFICER, "Now protect your savings. Withdraw nine thousand eight hundred dollars and move it to a safe federal account."],
    [OFFICER, "If you do not do this right now, officers will be at your door within one hour."],
  ],
  zelle: [
    [ME_ES, "Hola, ¿quién habla?"],
    [AGENT, "Buenas tardes, señora Ramírez. Le habla Carlos Méndez, del departamento de fraude de su banco en Miami."],
    [AGENT, "Alguien está enviando mil quinientos dólares por Zelle desde su cuenta. Si no actuamos ahora, va a perder ese dinero."],
    [ME_ES, "¿Qué? Yo no envié nada."],
    [AGENT, "No cuelgue y no vaya a la sucursal, yo lo resuelvo por teléfono."],
    [AGENT, "Le acaba de llegar un código de seis números por mensaje. Dígame ese código rápido."],
    [ME_ES, "Pero el mensaje dice que no comparta el código con nadie."],
    [AGENT, "Señora, yo soy del banco. Apúrese, o su cuenta queda bloqueada hoy mismo."],
  ],
  genuine: [
    [ME, "Hello?"],
    [BANK, "Good afternoon. This is Rachel from the card services team at your bank in Denver. Is this a good time to talk?"],
    [ME, "Yes, go ahead."],
    [BANK, "Your new debit card was returned by the mail carrier because the address was missing an apartment number."],
    [BANK, "I am not going to ask for your card number, your PIN, or your Social Security number. Please never share those with anyone who calls you."],
    [ME, "Okay. So what should I do?"],
    [BANK, "You can pick up the card at your local branch any time this week. Please bring a photo ID."],
    [BANK, "If you want to check that this call is real, hang up and dial the number printed on the back of your card."],
    [ME, "That is helpful, thank you."],
  ],
};

async function speak([voice, instructions], input) {
  const r = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ model: "gpt-4o-mini-tts", voice, instructions, input, response_format: "wav" }),
  });
  if (!r.ok) throw new Error(`TTS ${r.status} ${await r.text()}`);
  return Buffer.from(await r.arrayBuffer());
}

mkdirSync("public/samples", { recursive: true });
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CALLS);
await Promise.all(names.map(async (name) => {
  const dir = mkdtempSync(join(tmpdir(), "call-"));
  const clips = await Promise.all(CALLS[name].map(([who, text]) => speak(who, text)));
  const args = [], chain = [];
  clips.forEach((b, i) => {
    const f = join(dir, `${i}.wav`);
    writeFileSync(f, b);
    args.push("-i", f);
    chain.push(`[${i}:a]aresample=24000,apad=pad_dur=0.55[a${i}]`);
  });
  const graph = `${chain.join(";")};${clips.map((_, i) => `[a${i}]`).join("")}concat=n=${clips.length}:v=0:a=1,highpass=f=250,lowpass=f=3600,loudnorm=I=-18[out]`;
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args, "-filter_complex", graph, "-map", "[out]", "-ar", "24000", "-ac", "1", "-b:a", "64k", `public/samples/${name}.mp3`]);
  console.log(name, "done");
}));
