import Anthropic from "@anthropic-ai/sdk";

import type { Issue, Platform } from "@/types/humanize";
import { buildRewriterSystemPrompt } from "@/lib/platform-configs";

/** Thrown when the Claude API fails. The loop catches this and keeps progress. */
export class RewriterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RewriterError";
  }
}

// Rewriter model is fixed by the OPS-51 architecture decision (Sonnet 4.6),
// chosen over the SDK default for cost/nuance balance on rewriting.
const REWRITER_MODEL = "claude-sonnet-4-6";
const MAX_TOKENS = 2048;

let client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!client) {
    if (!process.env.ANTHROPIC_API_KEY) {
      throw new RewriterError("ANTHROPIC_API_KEY is not set. Add it to .env.local.");
    }
    client = new Anthropic(); // reads ANTHROPIC_API_KEY from env
  }
  return client;
}

export interface RewriteResult {
  text: string;
  systemPrompt: string;
  promptTokens: number;
  completionTokens: number;
}

/**
 * Rewrite `text` for `platform`, steering Claude away from the detector's
 * flagged `issues`. Returns the rewrite plus the exact system prompt and token
 * usage so the loop can persist them for debugging.
 */
export async function rewrite(
  text: string,
  platform: Platform,
  issues: Issue[]
): Promise<RewriteResult> {
  const systemPrompt = buildRewriterSystemPrompt(platform, issues);

  let message: Anthropic.Message;
  try {
    message = await getClient().messages.create({
      model: REWRITER_MODEL,
      max_tokens: MAX_TOKENS,
      system: systemPrompt,
      messages: [{ role: "user", content: text }],
    });
  } catch (err) {
    if (err instanceof Anthropic.APIError) {
      throw new RewriterError(
        `Claude API error (${err.status ?? "?"}): ${err.message}`
      );
    }
    throw new RewriterError(
      err instanceof Error ? err.message : "Unknown rewriter failure"
    );
  }

  // Concatenate text blocks; ignore any non-text block types.
  const out = message.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();

  if (!out) {
    throw new RewriterError("Claude returned an empty rewrite.");
  }

  return {
    text: out,
    systemPrompt,
    promptTokens: message.usage.input_tokens,
    completionTokens: message.usage.output_tokens,
  };
}
