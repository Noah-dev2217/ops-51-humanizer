"use client";

import { useState } from "react";

import { sessionStatusBadge } from "@/lib/format";
import type { Attempt, SessionStatus } from "@/types/humanize";

interface Props {
  final: Attempt;
  sessionStatus: SessionStatus | null;
  original: string;
}

export default function ResultCard({ final, sessionStatus, original }: Props) {
  const [showOriginal, setShowOriginal] = useState(false);
  const [copied, setCopied] = useState(false);

  const badge = sessionStatusBadge(sessionStatus);
  const shown = showOriginal ? original : final.text;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(final.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-medium text-neutral-700">Result</h2>
          <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${badge.classes}`}>
            {badge.label}
          </span>
          <span className="rounded-full border border-neutral-200 bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
            score {final.score} / {final.threshold}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowOriginal((v) => !v)}
            className="rounded-md border border-neutral-300 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
          >
            {showOriginal ? "Show final" : "Show original"}
          </button>
          <button
            type="button"
            onClick={copy}
            className="rounded-md bg-neutral-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-neutral-700"
          >
            {copied ? "Copied!" : "Copy"}
          </button>
        </div>
      </div>

      <pre className="whitespace-pre-wrap break-words rounded-md border border-neutral-200 bg-neutral-50 p-3 font-sans text-sm leading-relaxed text-neutral-900">
        {shown}
      </pre>

      {showOriginal && (
        <p className="mt-2 text-xs text-neutral-400">
          Showing your original draft. Toggle back to copy the humanized version.
        </p>
      )}
    </div>
  );
}
