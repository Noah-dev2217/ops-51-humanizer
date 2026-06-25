import { detect, DetectorError } from "@/lib/detector";
import { PLATFORM_CONFIGS } from "@/lib/platform-configs";
import { isPlatform } from "@/types/humanize";

// Thin, read-only proxy to the detector's /score for the live preview meter.
// No Supabase writes — preview scoring must not pollute sessions/attempts.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { text, platform } = (body ?? {}) as { text?: unknown; platform?: unknown };
  if (typeof text !== "string") {
    return Response.json({ error: "`text` must be a string." }, { status: 400 });
  }
  if (!isPlatform(platform)) {
    return Response.json({ error: "Invalid `platform`." }, { status: 400 });
  }

  // Too short to score meaningfully — return a benign, empty result (no detector call).
  if (text.trim().length < 10) {
    return Response.json({
      score: 0,
      passed: false,
      threshold: PLATFORM_CONFIGS[platform].threshold,
      issues: [],
    });
  }

  try {
    const result = await detect(text, platform);
    return Response.json(result); // detector response as-is
  } catch (err) {
    if (err instanceof DetectorError) {
      return Response.json({ error: err.message }, { status: 502 });
    }
    throw err;
  }
}
