"use client";

import { useState } from "react";

import { attemptLabel, scoreToneClasses } from "@/lib/format";
import type { Attempt } from "@/types/humanize";

interface Props {
  attempts: Attempt[];
  maxAttempts: number;
}

export default function AttemptHistory({ attempts, maxAttempts }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-lg border border-neutral-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium text-neutral-700"
      >
        <span>Attempt history ({attempts.length})</span>
        <span className="text-neutral-400">{open ? "▲" : "▼"}</span>
      </button>

      {open && (
        <div className="space-y-2 border-t border-neutral-100 p-3">
          {attempts.map((a) => (
            <AttemptRow key={a.attemptNumber} attempt={a} maxAttempts={maxAttempts} />
          ))}
        </div>
      )}
    </div>
  );
}

function AttemptRow({
  attempt,
  maxAttempts,
}: {
  attempt: Attempt;
  maxAttempts: number;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-md border border-neutral-200">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-sm"
      >
        <span className="font-medium text-neutral-700">
          {attemptLabel(attempt, maxAttempts)}
        </span>
        <span className="flex items-center gap-2">
          <span
            className={`rounded-full border px-2 py-0.5 text-xs font-medium ${scoreToneClasses(attempt.passed)}`}
          >
            {attempt.score} / {attempt.threshold}
          </span>
          <span className="text-neutral-400">{open ? "▲" : "▼"}</span>
        </span>
      </button>

      {open && (
        <div className="space-y-3 border-t border-neutral-100 px-3 py-2">
          <div>
            <div className="mb-1 text-xs font-medium uppercase tracking-wide text-neutral-400">
              Text
            </div>
            <pre className="whitespace-pre-wrap break-words rounded bg-neutral-50 p-2 font-sans text-sm text-neutral-800">
              {attempt.text}
            </pre>
          </div>

          <div>
            <div className="mb-1 text-xs font-medium uppercase tracking-wide text-neutral-400">
              Flagged tells ({attempt.issues.length})
            </div>
            {attempt.issues.length === 0 ? (
              <p className="text-sm text-neutral-500">None — clean pass.</p>
            ) : (
              <ul className="space-y-1">
                {attempt.issues.map((issue, idx) => (
                  <li key={idx} className="text-sm text-neutral-700">
                    <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs font-medium text-neutral-600">
                      {issue.category}
                    </span>{" "}
                    <span className="font-medium">&ldquo;{issue.tell}&rdquo;</span>
                    {issue.location_hint ? (
                      <span className="text-neutral-400"> ({issue.location_hint})</span>
                    ) : null}
                    <span className="text-neutral-400"> · −{issue.severity}</span>
                    {issue.suggestion ? (
                      <span className="block text-xs text-neutral-500">
                        → {issue.suggestion}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
