import type { Issue, Platform } from "@/types/humanize";

/**
 * Per-platform display metadata + rewriter guidance.
 *
 * NOTE on thresholds: the detector is the source of truth for pass/fail — the
 * loop reads `passed`/`threshold` straight from the /score response. The values
 * here are for UI display only (and must match detector/app/config/platform_rules.json).
 */
export interface PlatformConfig {
  label: string;
  threshold: number; // display only — detector owns the real decision
  guidance: string; // injected into the rewriter system prompt
}

export const PLATFORM_CONFIGS: Record<Platform, PlatformConfig> = {
  reddit: {
    label: "Reddit",
    threshold: 75,
    guidance:
      'Reddit voice: lowercase starts are fine. Fragments are fine. Mild profanity is fine. People don\'t write "I hope this helps" — they just answer. No corporate energy whatsoever. If the original is asking a question, it\'s okay to be uncertain or hedging ("idk, but..."). Short paragraphs. No bullet points unless the structure genuinely needs them.',
  },
  linkedin: {
    label: "LinkedIn",
    threshold: 65,
    guidance:
      'LinkedIn voice: professional but specific. The cringe to avoid is generic motivational content ("Here\'s what I learned", "3 lessons from...", "Excited to share"). Concrete details and numbers beat abstractions. First-person stories beat thought-leadership. Short paragraphs. No emoji bullet lists unless the original had them.',
  },
  outreach: {
    label: "Outreach (cold DM / email)",
    threshold: 70,
    guidance:
      'Cold outreach voice: short, specific, one clear ask. The cringe to avoid is template openers ("Hope you\'re doing well", "I came across your profile", "I wanted to reach out"). Reference something only this recipient would care about. Skip pleasantries unless brief and specific. No multi-paragraph monologues.',
  },
  facebook: {
    label: "Facebook",
    threshold: 70,
    guidance:
      'Facebook voice: conversational, casual, more relaxed than Reddit. Personal anecdotes okay. Can be longer than Reddit comments. People use "lol", "haha", em-dashes more naturally here. Avoid corporate or polished phrasing.',
  },
  email: {
    label: "Email reply",
    threshold: 65,
    guidance:
      'Email reply voice: match the formality of what they replied to (assume mid-formal unless context says otherwise). Avoid "I hope this email finds you well", "Thank you for reaching out", "Please don\'t hesitate". Get to the point. Sign off naturally — "thanks" or "best" or just first name.',
  },
};

/**
 * Format the detector's issues array as a bulleted list for the rewriter prompt,
 * e.g.  - "delve" (sentence 2) — use 'look at' or 'dig into' instead
 */
export function formatIssues(issues: Issue[]): string {
  if (issues.length === 0) {
    return "- (no specific tells flagged — tighten the voice and remove anything that reads as AI)";
  }
  return issues
    .map((i) => {
      const where = i.location_hint ? ` (${i.location_hint})` : "";
      const suggestion = i.suggestion ? ` — ${i.suggestion}` : "";
      return `- "${i.tell}"${where}${suggestion}`;
    })
    .join("\n");
}

/**
 * Build the full rewriter system prompt from the spec template.
 */
export function buildRewriterSystemPrompt(
  platform: Platform,
  issues: Issue[]
): string {
  const config = PLATFORM_CONFIGS[platform];
  return `You're rewriting a draft message to remove AI-style tells while preserving the author's voice and meaning.

PLATFORM: ${platform}

PLATFORM GUIDANCE:
${config.guidance}

THE DETECTOR FLAGGED THESE SPECIFIC ISSUES:
${formatIssues(issues)}

RULES (non-negotiable):
- Preserve original meaning. Do not add or remove information.
- Preserve the author's natural voice and word choice where possible.
- Allow grammar imperfections, fragments, contractions where they sound natural.
- Do not "polish" — polish reads as AI.
- Avoid the issues flagged above. Use the suggestions.
- Avoid em-dashes unless absolutely needed (max 1).
- Do not replace corporate-speak with different corporate-speak.

Return only the rewritten message. No preamble, no commentary, no quotes around it.`;
}
