// Shared types for the OPS-51 humanizer loop.
// Issue mirrors the Python detector's /score response exactly — keep in sync
// with detector/app/main.py (Issue model).

export const PLATFORMS = [
  "reddit",
  "linkedin",
  "outreach",
  "facebook",
  "email",
] as const;

export type Platform = (typeof PLATFORMS)[number];

export function isPlatform(value: unknown): value is Platform {
  return (
    typeof value === "string" && (PLATFORMS as readonly string[]).includes(value)
  );
}

/** One AI tell flagged by the detector. Matches the detector's Issue schema. */
export interface Issue {
  category: string; // "vocab" | "structure" | "punctuation" | "rhythm" | "platform"
  tell: string;
  severity: number;
  location_hint?: string | null;
  suggestion: string;
}

/** Raw detector /score response. */
export interface DetectorResult {
  score: number;
  passed: boolean;
  threshold: number;
  issues: Issue[];
}

/** One pass through the loop: the text that was scored + its result. */
export interface Attempt {
  attemptNumber: number; // 0 = original draft, 1..N = rewrites
  text: string;
  score: number;
  passed: boolean;
  threshold: number;
  issues: Issue[];
  isRewrite: boolean;
  // Debugging: the rewrite that produced THIS attempt's text (null for attempt 0).
  rewriteSystemPrompt?: string | null;
  rewriteResponse?: string | null;
  promptTokens?: number | null;
  completionTokens?: number | null;
}

export type SessionStatus = "passed" | "max_attempts" | "error";

export interface Session {
  id: string;
  platform: Platform;
  originalText: string;
  finalText: string | null;
  finalScore: number | null;
  status: SessionStatus;
  attemptCount: number;
}

// --- SSE event protocol (server -> client) --------------------------------
// Each event is sent as one `data: <json>\n\n` frame.

export interface AttemptEvent {
  type: "attempt";
  data: {
    sessionId: string;
    attempt: Attempt;
    maxAttempts: number;
  };
}

export interface CompleteEvent {
  type: "complete";
  data: {
    sessionId: string;
    status: SessionStatus;
    final: Attempt; // the BEST attempt (highest score), not necessarily the last
    attempts: Attempt[];
  };
}

export interface ErrorEvent {
  type: "error";
  data: {
    sessionId: string | null;
    message: string;
    // Whatever progress we made before failing — never thrown away.
    best: Attempt | null;
    attempts: Attempt[];
  };
}

export type HumanizeEvent = AttemptEvent | CompleteEvent | ErrorEvent;

/** Request body for POST /api/humanize. */
export interface HumanizeRequest {
  text: string;
  platform: Platform;
}
