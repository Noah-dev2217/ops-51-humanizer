# Claude Code Kickoff Prompt — OPS-51 Phase 2

## Prerequisites — do these before opening Claude Code

1. **Phase 1 calibration is clean.** All success criteria from the README's Phase 1 section are met. If any AI sample still scores as passing, or any human sample (especially `human_email_04` or Jon's LinkedIn posts) is failing, fix Phase 1 first.

2. **The detector is deployed to Hostinger VPS** and reachable via HTTPS. Note the URL.

3. **Supabase project exists.** Create one if needed at supabase.com — free tier is fine for V1. Note the project URL, anon key, and service role key.

4. **Anthropic API key** is available with sufficient credits for testing (rough estimate: 100 humanize sessions ≈ $5-10 in Sonnet 4.6 spend).

5. **Replace placeholders below** before pasting:
   - `{{DETECTOR_URL}}` → your deployed detector URL
   - `{{SUPABASE_URL}}` → your Supabase project URL
   - (Keep API keys in your local `.env`, don't paste them into the prompt)

## The prompt (paste this whole block into Claude Code, after substituting placeholders)

```
We're building Phase 2 of OPS-51, the FascinateCopy AI Humanizer Loop. Phase 1 (detector + calibration) is complete and deployed. This phase builds the Next.js app, the loop logic, the frontend, and Supabase persistence.

Read these files first in order:
1. docs/OPS-51_build_plan.md — full spec (re-read sections on Loop logic, Data model, Rewriter, Frontend)
2. docs/calibration_set.json — to understand sample structure (you'll use samples for integration testing)

ARCHITECTURE DECISIONS ALREADY MADE — do not re-decide:
- Next.js 14 App Router (NOT Pages Router)
- Detector is deployed and called via HTTP — do NOT build a new detector or duplicate detection logic
- Detector URL: {{DETECTOR_URL}}
- Loop logic lives in /api/humanize route, not the frontend
- Claude Sonnet 4.6 as rewriter (model id: claude-sonnet-4-6)
- Supabase for persistence (URL: {{SUPABASE_URL}})
- Streaming via Server-Sent Events from /api/humanize so attempts appear live in UI
- Return BEST attempt on max_attempts, not last attempt (this is critical, Claude does not improve monotonically)
- 5 max attempts as default
- No authentication system — Vercel project-level password protection is enough

DELIVERABLES FOR THIS PHASE:

1. Next.js project structure at /web:
   web/
     ├── app/
     │   ├── page.tsx                    # main UI
     │   ├── layout.tsx
     │   ├── globals.css
     │   └── api/
     │       └── humanize/
     │           └── route.ts            # the loop logic with SSE streaming
     ├── components/
     │   ├── PasteInput.tsx              # textarea + platform dropdown + submit button
     │   ├── AttemptStream.tsx           # live-updating list of attempts
     │   ├── ResultCard.tsx              # final output with copy button
     │   └── AttemptHistory.tsx          # collapsible history
     ├── lib/
     │   ├── detector.ts                 # client for the deployed /score endpoint
     │   ├── rewriter.ts                 # Claude API client + prompt construction
     │   ├── supabase.ts                 # supabase client setup
     │   └── platform-configs.ts         # thresholds + per-platform rewriter prompts
     ├── types/
     │   └── humanize.ts                 # shared types (Sample, Attempt, Session, Issue)
     ├── .env.local.example              # documented env vars, no secrets
     ├── package.json
     ├── next.config.js
     ├── tailwind.config.ts              # use Tailwind for styling
     └── README.md                       # local dev + deploy instructions

2. Supabase schema setup:
   - Create migration file at /web/supabase/migrations/0001_initial.sql
   - Tables: `sessions` and `attempts` per the spec
   - Include indexes and the on-delete-cascade foreign key
   - Document how to apply the migration in /web/README.md

3. /api/humanize route:
   - Accepts POST { text, platform }
   - Streams Server-Sent Events as each attempt completes
   - Each event payload: { type: "attempt" | "complete" | "error", data: {...} }
   - Final "complete" event includes session_id, final attempt (best score), status
   - On max_attempts, returns BEST attempt (highest score), not last attempt
   - Persists session + each attempt to Supabase as they happen (not just at end)
   - Saves full rewriter system prompt and response in attempts table for debugging

4. The rewriter:
   - System prompt template per the spec, with platform_guidance block injected per the spec
   - Detector's `issues` array formatted as bulleted constraints in the prompt
   - Use Claude Sonnet 4.6 via the Anthropic TypeScript SDK
   - Handle API errors gracefully — return current state of attempts so far, don't lose progress

5. The frontend:
   - Single page at /
   - PasteInput component: textarea (200px tall, auto-resize), platform dropdown (5 options matching the JSON), Humanize button (disabled while loading)
   - AttemptStream: shows attempts appearing live as SSE events arrive ("Attempt 1 of 5 — score 47..." then updates)
   - ResultCard: final text in a styled box, score badge (green if passed, amber if max_attempts), Copy button (writes to clipboard), Original vs Final toggle
   - AttemptHistory: collapsible, each attempt expandable to show text + issues that were flagged
   - Loading states everywhere — never leave UI blank during async work
   - Use Tailwind for styling, keep it clean and functional (this is an internal tool, no need for fancy animations)

6. Local dev experience:
   - `npm install && npm run dev` should just work
   - Document required env vars in .env.local.example (real values go in .env.local, gitignored)
   - Include 2-3 sample test inputs in /web/README.md so the team can paste them and verify the flow

CRITICAL IMPLEMENTATION NOTES:

- The detector URL is reachable via HTTPS. Use fetch with proper error handling. If it returns 500 or times out, fall back to returning whatever attempts you have so far with an "error" status.
- Streaming: use NextResponse with a ReadableStream, NOT a buffered response. The frontend uses EventSource or fetch() with a stream reader.
- Best attempt tracking: maintain `bestAttempt` separately from `currentText`. After every detector call, update bestAttempt if score is higher. Return bestAttempt at the end whether passed or max_attempts.
- Cost protection: log token counts per session for monitoring. Don't add hard cost caps in V1 — internal use, low volume.
- Type safety: define Issue, Attempt, Session as shared types. The detector returns Issue[] with specific fields (category, tell, severity, location_hint, suggestion) — match these exactly.

STOP CONDITION — checkpoint before final deploy:
After the local dev environment works end-to-end (run a sample paste through, watch attempts stream, see final result, check Supabase records), STOP and tell me you're ready for deployment review. Do NOT push to Vercel yet. Do NOT enable production env vars yet. I want to verify the local flow first.

Start by re-reading the spec, then propose your implementation plan: file structure + which component you'll build first + how you'll test the SSE streaming locally. I'll confirm before you write code.
```

---

## After Phase 2 stops at checkpoint

Test these flows manually before deploying:

1. **Happy path**: paste a known-AI sample (use one from `calibration_set.json` — e.g. `ai_reddit_01`), select Reddit, click Humanize. Verify attempts stream live. Verify final score is above 75. Verify Supabase has a session + N attempts.

2. **Max attempts**: paste a known-difficult sample (try `ai_linkedin_03` — the "Hot take" one — at LinkedIn). It might converge or might max out. Verify that on max_attempts, the result shown is the BEST attempt (highest score), not the last one.

3. **Already-passing input**: paste a known-human sample (use `human_email_04`). It should score above threshold on the first detector call and skip rewriting entirely. Attempt count should be 1.

4. **Each platform**: cycle through all 5 platforms with the same input text. Each should apply different rewriter guidance and different thresholds.

5. **Supabase records**: open the sessions and attempts tables and confirm row counts and content match what the UI showed.

6. **Copy button**: clipboard write works on both desktop and mobile.

Once all six pass, deploy to Vercel and enable password protection.

---

## After Vercel deploy

- Share the URL + password with Jon, Julia, Robert
- Ask each to run 5 real messages through it in their daily workflow
- Capture feedback in a shared doc — what worked, what failed, what felt off
- After 1 week of usage, sit down with the data and tune:
  - Banned vocab list (add new tells the team spotted)
  - Per-platform thresholds (raise if too many false passes, lower if too many max_attempts)
  - Rewriter prompts (adjust platform guidance based on what's actually being asked for)

This is the V1 → V1.1 iteration loop. Each tuning round should be 1-2 hours, not days.
