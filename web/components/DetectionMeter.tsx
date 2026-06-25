"use client";

import { useEffect, useRef, useState } from "react";

import type { DetectorResult, Issue, Platform } from "@/types/humanize";

interface Props {
  text: string;
  platform: Platform;
  /** Notifies the parent of the latest result (or null) — used for the button label. */
  onResult?: (result: DetectorResult | null) => void;
}

type Status = "idle" | "loading" | "loaded" | "error";

const DEBOUNCE_MS = 500;
const MIN_LENGTH = 10;

/** Fill color by band: <40 red, <threshold amber, ≥threshold green. */
function bandColor(score: number, threshold: number): string {
  if (score >= threshold) return "bg-green-500";
  if (score < 40) return "bg-red-500";
  return "bg-amber-500";
}

function severityDot(severity: number): string {
  if (severity >= 8) return "bg-red-500";
  if (severity >= 5) return "bg-amber-500";
  return "bg-neutral-400";
}

export default function DetectionMeter({ text, platform, onResult }: Props) {
  const [status, setStatus] = useState<Status>("idle");
  const [result, setResult] = useState<DetectorResult | null>(null);
  const [showFlags, setShowFlags] = useState(false);

  // Keep onResult in a ref so it isn't an effect dependency (would refetch on
  // every parent render).
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  useEffect(() => {
    const trimmed = text.trim();
    if (trimmed.length < MIN_LENGTH) {
      setStatus("idle");
      setResult(null);
      onResultRef.current?.(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setStatus("loading");
      fetch("/api/score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, platform }),
        signal: controller.signal,
      })
        .then(async (res) => {
          if (!res.ok) throw new Error(`score failed (${res.status})`);
          return (await res.json()) as DetectorResult;
        })
        .then((data) => {
          setResult(data);
          setStatus("loaded");
          onResultRef.current?.(data);
        })
        .catch((err) => {
          if (err?.name === "AbortError") return; // superseded by a newer request
          setStatus("error");
          setResult(null);
          onResultRef.current?.(null);
        });
    }, DEBOUNCE_MS);

    // Cleanup on text/platform change or unmount: cancel the pending debounce
    // and abort any in-flight request.
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, platform]);

  // Empty / too short → render nothing.
  if (status === "idle") return null;

  if (status === "error") {
    return (
      <p className="text-xs text-neutral-400">
        couldn&rsquo;t reach detector — Humanize button still works
      </p>
    );
  }

  const loading = status === "loading";
  // During loading keep the previous result's number/bar (just pulse it).
  const score = result?.score ?? 0;
  const threshold = result?.threshold ?? 0;
  const issues: Issue[] = result?.issues ?? [];
  const passing = !!result && score >= threshold;

  return (
    <div className="space-y-1.5">
      {/* Bar */}
      <div
        className={`relative h-2 w-full overflow-hidden rounded-full bg-neutral-200 ${loading ? "animate-pulse" : ""}`}
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${bandColor(score, threshold)}`}
          style={{ width: `${Math.max(0, Math.min(100, score))}%` }}
        />
        {/* Threshold marker */}
        {threshold > 0 && (
          <div
            className="absolute top-0 h-full w-px bg-neutral-500/60"
            style={{ left: `${threshold}%` }}
            aria-hidden
          />
        )}
      </div>

      {/* Caption */}
      <div className="flex items-center justify-between text-xs">
        <span className="text-neutral-600">
          Current score: <span className="font-medium">{score}</span> / {threshold}
        </span>
        <span className={passing ? "text-green-700" : "text-neutral-500"}>
          {passing
            ? "already passing"
            : `${issues.length} ${issues.length === 1 ? "tell" : "tells"} detected`}
        </span>
      </div>

      {/* What's flagged? */}
      {issues.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowFlags((v) => !v)}
            className="text-xs font-medium text-neutral-500 hover:text-neutral-700"
          >
            {showFlags ? "Hide" : "What's flagged?"}
          </button>
          {showFlags && (
            <ul className="mt-1.5 space-y-1">
              {issues.slice(0, 5).map((issue, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs text-neutral-700">
                  <span
                    className={`mt-1 h-1.5 w-1.5 flex-shrink-0 rounded-full ${severityDot(issue.severity)}`}
                    aria-hidden
                  />
                  <span>
                    <span className="font-medium">&ldquo;{issue.tell}&rdquo;</span>
                    {issue.suggestion ? (
                      <span className="text-neutral-500"> — {issue.suggestion}</span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
