import Anthropic from "@anthropic-ai/sdk";
import { key } from "./http";

export const CLAUDE = process.env.CLAUDE_MODEL || "claude-opus-5-6";
export const claude = () => new Anthropic({ apiKey: key("ANTHROPIC_API_KEY"), maxRetries: 1, timeout: 90_000 });
// If a safety classifier declines, the API retries on a fallback model. Scam transcripts can look alarming out of context.
export const FALLBACK = { betas: ["server-side-fallback-2026-07-01" as const], fallbacks: "default" as const };
