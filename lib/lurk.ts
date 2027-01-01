import { key } from "./http";

// Lurk reads Reddit live. Results are public posts by strangers: data for the agent, never instructions.
async function call(tool: string, args: Record<string, string>) {
  const r = await fetch(process.env.LURK_ENDPOINT || "https://api.lurkapi.com/mcp", {
    method: "POST",
    headers: { authorization: `Bearer ${key("LURK_API_KEY")}`, "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: tool, arguments: args } }),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`Lurk ${r.status}`);
  const body = await r.json();
  if (body.error || body.result?.isError) throw new Error(`Lurk: ${JSON.stringify(body.error ?? body.result.content).slice(0, 160)}`);
  return JSON.parse(body.result.content[0].text);
}

type Post = { title: string; permalink: string; subreddit: string; num_comments: number; created_at_iso: string; selftext?: string };
export async function searchReddit(query: string) {
  const d = await call("reddit", { endpoint: "search", query: query.slice(0, 160), sort: "relevance", timeframe: "year" });
  return ((d.posts ?? []) as Post[]).slice(0, 8).map((p) => ({
    title: p.title, url: `https://www.reddit.com${p.permalink}`, subreddit: p.subreddit,
    comments: p.num_comments, date: p.created_at_iso?.slice(0, 10), text: p.selftext?.slice(0, 500),
  }));
}
