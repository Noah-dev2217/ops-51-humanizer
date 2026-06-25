"use client";

import { attemptLabel, scoreToneClasses } from "@/lib/format";
import type { Attempt } from "@/types/humanize";

interface Props {
  attempts: Attempt[];
  maxAttempts: number;
  running: boolean;
}

export default function AttemptStream({ attempts, maxAttempts, running }: Props) {
  const last = attempts[attempts.length - 1];
  // While running: if the last attempt didn't pass, the loop is now rewriting.
  const showRewriting = running && last && !last.passed;
  const showScoring = running && attempts.length === 0;

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-4 shadow-sm">
      <h2 className="mb-3 text-sm font-medium text-neutral-700">Progress</h2>
      <ol className="space-y-2">
        {attempts.map((a) => (
          <li
            key={a.attemptNumber}
            className="flex items-center justify-between gap-3 text-sm"
          >
            <span className="text-neutral-700">{attemptLabel(a, maxAttempts)}</span>
            <span className="flex items-center gap-2">
              <span
                className={`rounded-full border px-2 py-0.5 text-xs font-medium ${scoreToneClasses(a.passed)}`}
              >
                {a.score} / {a.threshold}
              </span>
              <span className="text-xs text-neutral-400">
                {a.passed ? "passed" : `${a.issues.length} tells`}
              </span>
            </span>
          </li>
        ))}
      </ol>

      {(showScoring || showRewriting) && (
        <div className="mt-3 flex items-center gap-2 text-sm text-neutral-500">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-neutral-400 border-t-transparent" />
          {showScoring
            ? "Scoring the draft…"
            : `Rewriting (attempt ${(last?.attemptNumber ?? 0) + 1} of ${maxAttempts})…`}
        </div>
      )}
    </div>
  );
}
