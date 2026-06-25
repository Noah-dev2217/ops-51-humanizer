import type { Attempt, SessionStatus } from "@/types/humanize";

/** "Original draft" for attempt 0, otherwise "Rewrite N of M". */
export function attemptLabel(attempt: Attempt, maxAttempts: number): string {
  return attempt.attemptNumber === 0
    ? "Original draft"
    : `Rewrite ${attempt.attemptNumber} of ${maxAttempts}`;
}

/** Tailwind classes for a pass/fail score pill. */
export function scoreToneClasses(passed: boolean): string {
  return passed
    ? "bg-green-100 text-green-800 border-green-200"
    : "bg-amber-100 text-amber-800 border-amber-200";
}

export interface StatusBadge {
  label: string;
  classes: string;
}

export function sessionStatusBadge(status: SessionStatus | null): StatusBadge {
  switch (status) {
    case "passed":
      return { label: "Passed", classes: "bg-green-100 text-green-800 border-green-200" };
    case "max_attempts":
      return { label: "Max attempts — best result", classes: "bg-amber-100 text-amber-800 border-amber-200" };
    case "error":
      return { label: "Error — best so far", classes: "bg-red-100 text-red-800 border-red-200" };
    default:
      return { label: "—", classes: "bg-neutral-100 text-neutral-700 border-neutral-200" };
  }
}
