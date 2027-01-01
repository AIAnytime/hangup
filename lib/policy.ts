// The decision layer. Jev answers small yes/no questions, this file turns them into a decision.
// No model ever decides on its own that a call is a scam.

export const TACTICS = ["authority", "threat", "urgency", "isolation", "secret", "money", "remote"] as const;
export type Tactic = (typeof TACTICS)[number];
export type Level = "quiet" | "careful" | "hangup";
export type Line = { id: number; text: string; at: number };

export const TACTIC_LABEL: Record<Tactic, string> = {
  authority: "Claims authority",
  threat: "Makes a threat",
  urgency: "Rushes you",
  isolation: "Isolates you",
  secret: "Asks for SSN or code",
  money: "Asks for money",
  remote: "Wants your screen",
};

// How much each tactic alone moves the risk. Asking for a code is worse than sounding official.
const WEIGHT: Record<Tactic, number> = {
  authority: 0.25, threat: 0.35, urgency: 0.2, isolation: 0.5, secret: 0.6, money: 0.45, remote: 0.6,
};

export const SEEN = 0.6; // a tactic counts as present from this probability
export const CAREFUL = 0.4;
export const HANGUP = 0.7;

export type Signals = Record<Tactic, number>;
export const noSignals = (): Signals => Object.fromEntries(TACTICS.map((t) => [t, 0])) as Signals;

// Independent evidence adds up (noisy-or). A caller who asks you to verify them lowers it.
export function risk(signals: Signals, invitesChecking: number): number {
  // Family asks for money too. A money request is only heavy evidence next to authority, a threat or isolation.
  const pressured = Math.max(signals.authority, signals.threat, signals.isolation) >= SEEN;
  const weight = (t: Tactic) => (t === "money" && !pressured ? 0.25 : WEIGHT[t]);
  const clean = TACTICS.reduce((left, t) => left * (1 - weight(t) * (signals[t] < 0.3 ? 0 : signals[t])), 1);
  return (1 - clean) * (1 - 0.6 * invitesChecking);
}

export const level = (r: number): Level => (r >= HANGUP ? "hangup" : r >= CAREFUL ? "careful" : "quiet");

// Long numbers never leave the browser: SSNs, cards, one-time codes, phone numbers. Amounts of money stay readable.
// TinyASR can drop the word "dollars", so a lone 9,800 or 98,000 counts as money. Six digits stay hidden: that is a code.
const DIGIT_WORD = "(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|double|triple|cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)";
const SPOKEN = new RegExp(`(?<![\\p{L}])${DIGIT_WORD}(?:[\\s,-]+${DIGIT_WORD}){3,}(?![\\p{L}])`, "giu");
const WRITTEN = /(\$|usd)?\s*\d(?:[\s,-]{0,2}\d){3,}(\s*(?:\$|usd|dollars|bucks|thousand|million|dólares|mil|millones))?/giu;
export function redact(text: string): string {
  return text
    .replace(WRITTEN, (m, before, after) => (before || after || /^\s*\d{1,2},\d{3}$/.test(m) ? m : `${/^\s/.test(m) ? " " : ""}[number]`))
    .replace(SPOKEN, "[number]");
}

// Shown the instant a tactic appears, before any agent answers.
export const INSTANT: Record<"en" | "es", Record<Tactic, string>> = {
  en: {
    authority: "I will call your office back on its official number",
    threat: "Please send this to me in writing",
    urgency: "I never decide anything on a call",
    isolation: "I am hanging up now and calling my family",
    secret: "I never share my Social Security number or codes on a call",
    money: "I will not move any money because of a phone call",
    remote: "I will not install anything or share my screen",
  },
  es: {
    authority: "Voy a llamar yo al número oficial de su oficina",
    threat: "Por favor envíeme esto por escrito",
    urgency: "Nunca decido nada por teléfono",
    isolation: "Voy a colgar ahora y llamar a mi familia",
    secret: "Nunca doy códigos ni mi número de Seguro Social por teléfono",
    money: "No voy a mover dinero por una llamada",
    remote: "No voy a instalar nada ni compartir mi pantalla",
  },
};
