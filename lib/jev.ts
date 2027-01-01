import { key } from "./http";

type Question =
  | { type: "noul"; instructions: string }
  | { type: "choice"; instructions: string; criteria: Record<string, string> };
type Answer = { noul?: number; choice?: string; confidence?: number };

export async function jev(state: unknown, questions: Record<string, Question>): Promise<Record<string, Answer>> {
  const r = await fetch("https://api.typesafe.ai/v1/systemone", {
    method: "POST",
    headers: { authorization: `Bearer ${key("JEV_API_KEY")}`, "content-type": "application/json" },
    body: JSON.stringify({ model: process.env.JEV_MODEL || "jev-latest", state, questions }),
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw new Error(`Jev ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return (await r.json()).answers;
}
