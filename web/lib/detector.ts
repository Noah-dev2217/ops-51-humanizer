import type { DetectorResult, Platform } from "@/types/humanize";

/**
 * Thrown when the detector service is unreachable, times out, or errors.
 * The loop catches this and returns progress-so-far rather than failing silently.
 */
export class DetectorError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DetectorError";
  }
}

const DETECTOR_TIMEOUT_MS = 15_000;

function detectorBaseUrl(): string {
  const url = process.env.DETECTOR_URL;
  if (!url) {
    throw new DetectorError(
      "DETECTOR_URL is not set. Add it to .env.local (e.g. http://127.0.0.1:8000)."
    );
  }
  // Use exactly as provided — protocol is env-driven (HTTP local, HTTPS prod).
  return url.replace(/\/+$/, "");
}

/**
 * Score `text` for `platform` against the deployed detector.
 * Throws DetectorError on connection refused, non-2xx, timeout, or bad payload.
 */
export async function detect(
  text: string,
  platform: Platform
): Promise<DetectorResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DETECTOR_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${detectorBaseUrl()}/score`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, platform }),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (err) {
    const reason =
      err instanceof Error && err.name === "AbortError"
        ? `timed out after ${DETECTOR_TIMEOUT_MS}ms`
        : err instanceof Error
          ? err.message
          : "connection failed";
    throw new DetectorError(`Detector unreachable at ${process.env.DETECTOR_URL}: ${reason}`);
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new DetectorError(
      `Detector returned ${res.status} ${res.statusText}${body ? `: ${body.slice(0, 300)}` : ""}`
    );
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new DetectorError("Detector returned a non-JSON response.");
  }

  const result = data as Partial<DetectorResult>;
  if (
    typeof result.score !== "number" ||
    typeof result.passed !== "boolean" ||
    typeof result.threshold !== "number" ||
    !Array.isArray(result.issues)
  ) {
    throw new DetectorError("Detector response did not match the expected schema.");
  }

  return result as DetectorResult;
}
