import { z } from "zod";

export const Lines = z.array(z.object({ id: z.number().int(), text: z.string().max(600), at: z.number() })).min(1).max(400);
export const Lang = z.enum(["en", "es"]);

export const key = (name: string) => {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is missing in .env`);
  return v;
};

// These routes spend paid API credit, so only this app's own page may call them.
export function route<T extends z.ZodType>(schema: T, run: (body: z.infer<T>, signal: AbortSignal) => Promise<Response | object>) {
  return async (req: Request) => {
    const origin = req.headers.get("origin");
    if (origin && new URL(origin).host !== req.headers.get("host")) return Response.json({ error: "Wrong origin" }, { status: 403 });
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
    try {
      const out = await run(parsed.data, req.signal);
      return out instanceof Response ? out : Response.json(out);
    } catch (e) {
      console.error(req.url, e instanceof Error ? e.message : e);
      return Response.json({ error: e instanceof Error ? e.message.slice(0, 200) : "Failed" }, { status: 502 });
    }
  };
}

export const transcript = (lines: { text: string; at: number }[]) => lines.map((l) => `[${Math.round(l.at)}s] ${l.text}`).join("\n");
