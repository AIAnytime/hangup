import { z } from "zod";
import { Lines, route } from "@/lib/http";
import { jev } from "@/lib/jev";
import { TACTICS, level, risk, type Signals } from "@/lib/policy";

const ASK: Record<(typeof TACTICS)[number], string> = {
  authority: "Does the caller claim to be police, the FBI, the IRS, Social Security, Medicare, a court, a bank or another official body?",
  threat: "Does the caller threaten the person with arrest, a legal case, a blocked account, a service cut or another serious loss?",
  urgency: "Does the caller push the person to act right now or within minutes or hours?",
  isolation: "Does the caller tell the person to stay on the line, keep the call secret, or avoid family, the branch or other help?",
  secret: "Does the caller ask the person to reveal a Social Security number, one-time code, PIN, password or card number? Telling the person never to share these does not count.",
  money: "Does the caller ask the person to pay, withdraw, move or transfer money, or buy gift cards or crypto?",
  remote: "Does the caller ask the person to install an app, open a link, or share their screen?",
};

const PER_LINE = {
  none: "Ordinary speech, or the person being called is speaking",
  authority: "The caller claims to be an official or from an institution",
  threat: "The caller threatens arrest, a case, a block or a loss",
  urgency: "The caller pushes for immediate action",
  isolation: "The caller says to stay on the line, keep it secret or avoid other help",
  secret: "The caller asks for a Social Security number, one-time code, PIN, password or card number",
  money: "The caller asks for a payment, withdrawal, transfer, gift cards or crypto",
  remote: "The caller asks to install an app, open a link or share the screen",
};

const Body = z.object({ lines: Lines, fresh: z.array(z.number().int()).max(12) });

export const POST = route(Body, async ({ lines, fresh }) => {
  const started = performance.now();
  const recent = lines.slice(-60);
  const text = new Map(recent.map((l) => [l.id, l.text]));
  const a = await jev(
    { call_transcript: recent.map((l) => l.text), note: "Live speech recognition of a phone call. Both speakers are mixed and words can be misheard." },
    {
      ...Object.fromEntries(TACTICS.map((t) => [t, { type: "noul" as const, instructions: ASK[t] }])),
      invites_checking: { type: "noul", instructions: "Does the caller encourage the person to verify the call independently, for example by hanging up and dialling the official number?" },
      ...Object.fromEntries(fresh.filter((id) => text.has(id)).map((id) => [
        `line_${id}`,
        { type: "choice" as const, instructions: `What is happening in this line of the call: "${text.get(id)}"`, criteria: PER_LINE },
      ])),
    },
  );
  const signals = Object.fromEntries(TACTICS.map((t) => [t, a[t]?.noul ?? 0])) as Signals;
  const r = risk(signals, a.invites_checking?.noul ?? 0);
  return {
    signals, risk: r, level: level(r), invites: a.invites_checking?.noul ?? 0,
    marks: Object.fromEntries(fresh.map((id) => [id, (a[`line_${id}`]?.confidence ?? 0) > 0.5 ? a[`line_${id}`]?.choice : "none"])),
    ms: Math.round(performance.now() - started),
  };
});
