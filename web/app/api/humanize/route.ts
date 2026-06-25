import { randomUUID } from "node:crypto";

import { detect, DetectorError } from "@/lib/detector";
import { rewrite, RewriterError, type RewriteResult } from "@/lib/rewriter";
import {
  createSession,
  saveAttempt,
  updateSession,
} from "@/lib/supabase";
import {
  isPlatform,
  type Attempt,
  type HumanizeEvent,
  type Platform,
} from "@/types/humanize";

// Node runtime: required for the Anthropic + Supabase SDKs and for unbuffered
// streaming. force-dynamic so the route is never statically optimized/cached.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_ATTEMPTS = Number(process.env.HUMANIZE_MAX_ATTEMPTS ?? "5");

function sseHeaders(): HeadersInit {
  return {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no", // disable proxy buffering so frames flush live
  };
}

export async function POST(req: Request): Promise<Response> {
  // --- validate request (plain JSON errors, not SSE) ---
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const { text, platform } = (body ?? {}) as {
    text?: unknown;
    platform?: unknown;
  };
  if (typeof text !== "string" || text.trim().length === 0) {
    return Response.json({ error: "`text` must be a non-empty string." }, { status: 400 });
  }
  if (!isPlatform(platform)) {
    return Response.json(
      { error: "`platform` must be one of: reddit, linkedin, outreach, facebook, email." },
      { status: 400 }
    );
  }

  const userEmail = req.headers.get("x-user-email"); // optional attribution

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const encoder = new TextEncoder();
      const send = (event: HumanizeEvent) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };

      const sessionId = randomUUID();
      const attempts: Attempt[] = [];
      let best: Attempt | null = null;
      let currentText = text;
      // The rewrite that produced `currentText` (null for the original draft).
      let pendingRewrite: RewriteResult | null = null;

      await createSession({ id: sessionId, platform: platform as Platform, originalText: text, userEmail });

      try {
        for (let i = 0; i <= MAX_ATTEMPTS; i++) {
          const result = await detect(currentText, platform as Platform);

          const attempt: Attempt = {
            attemptNumber: i,
            text: currentText,
            score: result.score,
            passed: result.passed,
            threshold: result.threshold,
            issues: result.issues,
            isRewrite: i > 0,
            rewriteSystemPrompt: pendingRewrite?.systemPrompt ?? null,
            rewriteResponse: pendingRewrite ? currentText : null,
            promptTokens: pendingRewrite?.promptTokens ?? null,
            completionTokens: pendingRewrite?.completionTokens ?? null,
          };

          attempts.push(attempt);
          await saveAttempt(sessionId, attempt);
          send({ type: "attempt", data: { sessionId, attempt, maxAttempts: MAX_ATTEMPTS } });

          if (!best || attempt.score > best.score) best = attempt;

          if (attempt.passed) {
            await updateSession(sessionId, {
              status: "passed",
              finalText: attempt.text,
              finalScore: attempt.score,
              attemptCount: attempts.length,
            });
            send({ type: "complete", data: { sessionId, status: "passed", final: attempt, attempts } });
            controller.close();
            return;
          }

          if (i === MAX_ATTEMPTS) break;

          // Not passed and attempts remain — rewrite, targeting the flagged issues.
          pendingRewrite = await rewrite(currentText, platform as Platform, result.issues);
          currentText = pendingRewrite.text;
        }

        // Ran out of attempts without passing — return the BEST attempt, not the last.
        const final = best as Attempt; // guaranteed: loop runs at least once
        await updateSession(sessionId, {
          status: "max_attempts",
          finalText: final.text,
          finalScore: final.score,
          attemptCount: attempts.length,
        });
        send({ type: "complete", data: { sessionId, status: "max_attempts", final, attempts } });
        controller.close();
      } catch (err) {
        // Detector or Claude failed mid-loop. Persist + return progress so far.
        const message =
          err instanceof DetectorError || err instanceof RewriterError
            ? err.message
            : err instanceof Error
              ? err.message
              : "Unexpected error during humanize loop.";

        await updateSession(sessionId, {
          status: "error",
          finalText: best?.text ?? null,
          finalScore: best?.score ?? null,
          attemptCount: attempts.length,
        });
        send({ type: "error", data: { sessionId, message, best, attempts } });
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: sseHeaders() });
}
