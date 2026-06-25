import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Attempt, Platform, SessionStatus } from "@/types/humanize";

/**
 * Server-only Supabase client using the service-role key (bypasses RLS).
 * Returns null if env isn't configured so local dev still runs before Supabase
 * is wired up — persistence is then skipped with a console warning.
 */
let cached: SupabaseClient | null | undefined;

function getSupabase(): SupabaseClient | null {
  if (cached !== undefined) return cached;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.warn(
      "[supabase] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set — persistence disabled."
    );
    cached = null;
    return cached;
  }
  cached = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}

export interface CreateSessionInput {
  id: string;
  platform: Platform;
  originalText: string;
  userEmail?: string | null;
}

export async function createSession(input: CreateSessionInput): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  const { error } = await sb.from("sessions").insert({
    id: input.id,
    platform: input.platform,
    original_text: input.originalText,
    user_email: input.userEmail ?? null,
    status: "error", // placeholder until the loop resolves; updated at the end
    attempt_count: 0,
  });
  if (error) console.error("[supabase] createSession failed:", error.message);
}

export async function saveAttempt(
  sessionId: string,
  attempt: Attempt
): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  const { error } = await sb.from("attempts").insert({
    session_id: sessionId,
    attempt_number: attempt.attemptNumber,
    text: attempt.text,
    score: attempt.score,
    issues: attempt.issues,
    is_rewrite: attempt.isRewrite,
    rewrite_system_prompt: attempt.rewriteSystemPrompt ?? null,
    rewrite_response: attempt.rewriteResponse ?? null,
    prompt_tokens: attempt.promptTokens ?? null,
    completion_tokens: attempt.completionTokens ?? null,
  });
  if (error) console.error("[supabase] saveAttempt failed:", error.message);
}

export interface UpdateSessionInput {
  status: SessionStatus;
  finalText: string | null;
  finalScore: number | null;
  attemptCount: number;
}

export async function updateSession(
  sessionId: string,
  patch: UpdateSessionInput
): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  const { error } = await sb
    .from("sessions")
    .update({
      status: patch.status,
      final_text: patch.finalText,
      final_score: patch.finalScore,
      attempt_count: patch.attemptCount,
    })
    .eq("id", sessionId);
  if (error) console.error("[supabase] updateSession failed:", error.message);
}
