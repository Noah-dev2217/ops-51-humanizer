# OPS-51 — Manual Input AI Humanizer Loop

**Build spec — internal FascinateCopy tool**

## Goal

A web app where a user pastes a draft, picks a target platform, and the tool loops Claude rewrites against a heuristic AI-detector until the draft passes a platform-specific threshold (or hits max attempts).

## Architecture

```
[Next.js on Vercel]
    ├─ Frontend (paste box, dropdown, output, history)
    └─ /api/humanize  ← owns the loop logic
         ├─ POST /score → [FastAPI detector, Hostinger VPS]
         ├─ POST messages → [Claude API]
         └─ insert/update → [Supabase: sessions, attempts]
```

No n8n. The loop is ~30 lines of TypeScript in the Next.js API route. Detector is a separate Python service so we can tune the heuristics without touching the frontend, and so we can swap in an ML model later as a second signal if we want.

## The Detector (Python / FastAPI)

This is the riskiest piece. Build it first and calibrate before anything else.

### Scoring model

Start at 100 (perfectly human). Subtract points for each AI tell found. Final score capped at [0, 100]. Pass threshold is platform-specific.

### Tell categories

**1. Vocab tells** — banned word/phrase list, -3 to -8 each, capped at -30 total to avoid runaway

```python
BANNED_VOCAB = {
    # high-severity (-8)
    "in today's": 8, "in the realm of": 8, "ever-evolving": 8,
    "it's important to note": 8, "navigate the complexities": 8,
    # medium (-5 to -6)
    "delve": 5, "tapestry": 6, "seamless": 5, "unleash": 6, "unlock": 5,
    "elevate": 5, "dive into": 5, "game-changer": 6, "paradigm shift": 7,
    "synergy": 6, "cutting-edge": 5, "leverage": 5, "holistic": 5,
    "realm": 5, "journey": 4, "landscape": 4, "robust": 4,
    # low (-3)
    "moreover": 3, "furthermore": 3, "additionally": 3,
}
```

This list will grow. Make it a config file the team can edit without redeploying.

**2. Structural tells** — regex patterns, -10 to -18 each

```python
STRUCTURAL_PATTERNS = [
    (r"\bnot just\s+\w+[\w\s,]*,?\s+(but|but also)\b", 15, "not just X but Y"),
    (r"it's not (just )?about .+?[—,] it's about", 18, "it's not about X it's about Y"),
    (r"^(In today's|When it comes to|In the world of|In the realm of)", 12, "generic opener"),
    (r"\b(firstly|secondly|thirdly|in conclusion|to summarize)\b", 8, "essay connectors"),
    (r"\b(here's the thing|here's what|the truth is)\b", 6, "LinkedIn cringe opener"),
    (r"\bExcited to (announce|share)\b", 15, "corporate announcement opener"),
]
```

**3. Punctuation tells**

- Em-dash density: count em-dashes per 100 words. >2 per 100 → -10. Modern AI loves em-dashes.
- Perfect punctuation streak: no contractions + no fragments + no comma splices across 5+ sentences → -12. Real writing has friction.

**4. Rhythm tells (burstiness)**

Calculate standard deviation of sentence lengths (in words). Low std dev = uniform = AI. High = bursty = human.

- std_dev < 4 across 5+ sentences → -10
- std_dev < 2 → -15 (very uniform)

Skip this check for messages under 4 sentences.

**5. Tricolon overuse**

Pattern: "X, Y, and Z" — humans use sometimes, AI uses constantly. Count tricolons per paragraph. >1 per paragraph → -8 per extra.

### Per-platform tuning

Each platform applies a modifier on top of the base score:

| Platform | Threshold | Modifier |
|---|---|---|
| Reddit | 75 | -15 if Title Case opener, +5 if lowercase start, +5 if contractions, -10 if any "Excited to" |
| LinkedIn | 65 | -20 if "Here's what I learned", -10 if no specific detail/number |
| Outreach | 70 | -15 if generic opener ("Hope you're well", "I came across"), -10 if no personalization |
| Facebook | 70 | similar to Reddit but less anti-corporate |
| Email reply | 65 | most lenient, but penalize "I hope this email finds you well" hard (-15) |

### Detector API

```
POST /score
{
  "text": "...",
  "platform": "reddit" | "linkedin" | "outreach" | "facebook" | "email"
}

Returns:
{
  "score": 62,
  "passed": false,
  "threshold": 75,
  "issues": [
    {
      "category": "vocab",
      "tell": "delve",
      "severity": 5,
      "location_hint": "sentence 2",
      "suggestion": "use 'look at' or 'dig into'"
    },
    {
      "category": "structure",
      "tell": "not just X but Y",
      "severity": 15,
      "suggestion": "split into two sentences or pick one"
    },
    {
      "category": "rhythm",
      "tell": "uniform sentence length (low burstiness)",
      "severity": 10,
      "suggestion": "vary sentence length, add a short punchy one"
    }
  ]
}
```

The `issues` array is the critical output — it's what we feed back into the rewriter prompt so Claude knows what specifically to fix.

### Calibration step (do this before declaring the detector "done")

Build a calibration set:
- 20 obviously AI samples (raw Claude/GPT outputs, no editing)
- 20 obviously human samples (real Reddit comments, real DMs the team has sent, Jon's own writing)
- 10 borderline (lightly edited AI, or polished human writing)

Run the detector on all 50. Tune severities until:
- All "obviously AI" score below their platform threshold
- All "obviously human" score above
- Borderline cases land in the borderline range

Document the calibration set in the repo so future tuning has a regression baseline.

## The Rewriter (Claude via Next.js API)

### Model choice

Claude Sonnet 4.6 (`claude-sonnet-4-6`). Haiku is tempting for cost but the rewriter needs to handle nuance (preserve voice, target specific issues). Sonnet pays off.

### System prompt template

```
You're rewriting a draft message to remove AI-style tells while preserving the author's voice and meaning.

PLATFORM: {platform}

PLATFORM GUIDANCE:
{platform_guidance}

THE DETECTOR FLAGGED THESE SPECIFIC ISSUES:
{formatted_issues}

RULES (non-negotiable):
- Preserve original meaning. Do not add or remove information.
- Preserve the author's natural voice and word choice where possible.
- Allow grammar imperfections, fragments, contractions where they sound natural.
- Do not "polish" — polish reads as AI.
- Avoid the issues flagged above. Use the suggestions.
- Avoid em-dashes unless absolutely needed (max 1).
- Do not replace corporate-speak with different corporate-speak.

Return only the rewritten message. No preamble, no commentary, no quotes around it.
```

### Per-platform guidance blocks

**Reddit**:
```
Reddit voice: lowercase starts are fine. Fragments are fine. Mild profanity is fine. People don't write "I hope this helps" — they just answer. No corporate energy whatsoever. If the original is asking a question, it's okay to be uncertain or hedging ("idk, but..."). Short paragraphs. No bullet points unless the structure genuinely needs them.
```

**LinkedIn**:
```
LinkedIn voice: professional but specific. The cringe to avoid is generic motivational content ("Here's what I learned", "3 lessons from...", "Excited to share"). Concrete details and numbers beat abstractions. First-person stories beat thought-leadership. Short paragraphs. No emoji bullet lists unless the original had them.
```

**Outreach**:
```
Cold outreach voice: short, specific, one clear ask. The cringe to avoid is template openers ("Hope you're doing well", "I came across your profile", "I wanted to reach out"). Reference something only this recipient would care about. Skip pleasantries unless brief and specific. No multi-paragraph monologues.
```

**Facebook**:
```
Facebook voice: conversational, casual, more relaxed than Reddit. Personal anecdotes okay. Can be longer than Reddit comments. People use "lol", "haha", em-dashes more naturally here. Avoid corporate or polished phrasing.
```

**Email reply**:
```
Email reply voice: match the formality of what they replied to (assume mid-formal unless context says otherwise). Avoid "I hope this email finds you well", "Thank you for reaching out", "Please don't hesitate". Get to the point. Sign off naturally — "thanks" or "best" or just first name.
```

### Formatted issues injection

Format the detector's issues array as a bulleted list in the prompt:

```
- "delve" (sentence 2) — use 'look at' or 'dig into' instead
- "not just X but Y" construction — split into two sentences or pick one
- uniform sentence length — vary it, add a short punchy one
```

## Loop logic (Next.js API route)

```typescript
// /api/humanize/route.ts
const MAX_ATTEMPTS = 5;

async function humanize(text: string, platform: string) {
  const sessionId = await createSession({ text, platform });
  const attempts = [];
  let currentText = text;
  let bestAttempt = null;

  for (let i = 0; i <= MAX_ATTEMPTS; i++) {
    const { score, passed, issues } = await detect(currentText, platform);
    const attempt = {
      sessionId,
      attemptNumber: i,
      text: currentText,
      score,
      issues,
      isRewrite: i > 0,
    };
    attempts.push(attempt);
    await saveAttempt(attempt);

    if (!bestAttempt || score > bestAttempt.score) bestAttempt = attempt;

    if (passed) {
      await updateSession(sessionId, { status: 'passed', final: attempt });
      return { status: 'passed', final: attempt, attempts };
    }

    if (i === MAX_ATTEMPTS) break;

    currentText = await rewrite(currentText, platform, issues);
  }

  await updateSession(sessionId, { status: 'max_attempts', final: bestAttempt });
  return { status: 'max_attempts', final: bestAttempt, attempts };
}
```

Return the **best** attempt (highest score) on max_attempts, not the last — Claude doesn't always improve monotonically.

## Data model (Supabase)

```sql
create table sessions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  user_email text,
  platform text not null,
  original_text text not null,
  final_text text,
  final_score int,
  status text, -- 'passed' | 'max_attempts' | 'error'
  attempt_count int default 0
);

create table attempts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references sessions(id) on delete cascade,
  attempt_number int not null,
  text text not null,
  score int not null,
  issues jsonb,
  is_rewrite boolean default false,
  created_at timestamptz default now()
);

create index on attempts(session_id, attempt_number);
```

## Frontend (Next.js App Router)

Single page at `/`. Sections:

1. **Input card**
   - Textarea (paste box, ~200px tall, auto-resize)
   - Platform dropdown (5 options)
   - "Humanize" button (disabled while loading)

2. **Loading state**
   - Show "Attempt N of 5..." live as attempts come back (use streaming or polling)
   - Optimistic: stream attempts as they happen so the user sees progress

3. **Result card**
   - Final text in a styled box
   - Score badge (green if passed, amber if max_attempts)
   - "Copy" button
   - Original vs final diff toggle

4. **Attempt history (collapsible)**
   - Each attempt: number, score, expandable to show text + issues that were flagged
   - Useful for debugging the detector

### Streaming attempts

Use Server-Sent Events from `/api/humanize` so each attempt appears as it completes. Better UX than waiting 15s for the whole loop. Standard Next.js streaming response.

### Auth

Vercel password protection (project-level) is enough for internal use. No need for NextAuth at v1. Add per-user logging via a `user_email` header the team sets per-session if we want attribution later.

## Build order

1. **Detector service** — FastAPI on Hostinger VPS. Get `/score` working with the full ruleset.
2. **Calibration** — run the 50-sample set, tune severities, document.
3. **Supabase schema** — create tables, get connection string into Vercel env.
4. **Next.js API route** — the loop, no UI yet. Test via curl.
5. **Frontend** — paste box, dropdown, button, result, history. Streaming last.
6. **Deploy + password protect** — Vercel deploy, enable password protection, share with team.
7. **Internal review** — Jon, Julia, Robert each run 5 real messages through it. Capture feedback. Tune.

Realistic estimate: detector + calibration is one focused session (3-4 hrs). Everything else is another session (3-5 hrs). Two evenings of work.

## Open implementation questions

- **ML detector as secondary signal?** Could add `roberta-base-openai-detector` as a v1.1 second score. Defer until we see heuristic detector limits in practice.
- **Logging full Claude prompts/responses?** Yes, store the full prompt and full response in the `attempts.issues` jsonb (extend the schema) — costs nothing and saves us when we need to debug "why did Claude rewrite it that way."
- **Banned word list governance?** Make it a JSON file in the repo, anyone on the team can PR additions. Reload on each request (cheap) so updates are instant.
- **Threshold tuning post-launch?** Track pass rates per platform after a week. If Reddit passes 95% on first try, threshold is too low. If LinkedIn never passes, too high.
