# OPS-51 — Manual Input AI Humanizer Loop

Internal FascinateCopy tool. Web app where a user pastes a draft, picks a target platform, and the system loops Claude rewrites against a heuristic AI detector until the draft passes a platform-specific threshold (or hits max attempts).

## Architecture (one paragraph)

Next.js on Vercel hosts the frontend and an `/api/humanize` route that owns the loop. The route calls a Python FastAPI detector service (deployed to the FC Hostinger VPS), then calls the Claude API for rewrites, then writes session and attempt records to Supabase. The detector uses heuristic rules only — no ML classifier in V1. Loop runs up to 5 attempts and returns the best-scoring version. See `OPS-51_build_plan.md` for full architecture.

## Project files

| File | What it is | When you use it |
|---|---|---|
| `README.md` | This file | Start here |
| `OPS-51_build_plan.md` | Full build spec — detector rules, API contracts, data model, prompts | Reference throughout. Claude Code reads this. |
| `calibration_set.json` | 50 labeled samples (20 AI + 20 human + 10 borderline) | Phase 1 detector calibration |
| `calibration_collection_guide.md` | How samples were sourced; how to add more in V2 | When the team wants to expand the set later |
| `claude_code_kickoff_phase1.md` | The prompt you paste into Claude Code to start Phase 1 | When you start the detector build |
| `claude_code_kickoff_phase2.md` | The prompt you paste into Claude Code to start Phase 2 | After Phase 1 calibration is clean |
| `deployment_notes.md` | Quick reference for VPS + Vercel + Supabase setup | Between Phase 1 and Phase 2, and at final deploy |

## Sequence of operations

### Phase 0 — Project setup (5 min, you do this manually)

```bash
mkdir ops-51-humanizer && cd ops-51-humanizer
git init
mkdir docs prompts
```

Drop the docs into the right folders:
- `docs/OPS-51_build_plan.md`
- `docs/calibration_set.json`
- `docs/calibration_collection_guide.md`
- `docs/deployment_notes.md`
- `prompts/claude_code_kickoff_phase1.md`
- `prompts/claude_code_kickoff_phase2.md`

### Phase 1 — Detector + calibration (Claude Code, ~3-4 hrs)

1. Open `prompts/claude_code_kickoff_phase1.md`
2. Copy the prompt block inside the code fence
3. Run `claude` in the project root
4. Paste the prompt
5. Let Claude Code propose its plan before writing code; redirect if needed
6. When it stops at the checkpoint, review the calibration table

**Phase 1 success criteria** (do not move to Phase 2 until all green):
- All 20 AI samples score below their platform threshold
- All 20 human samples score above their platform threshold
- Jon's 3 LinkedIn posts (human_linkedin_01-03) specifically pass the LinkedIn threshold of 65
- Jon's LinkedIn comment (human_linkedin_04) passes despite "not X. It's Y." rhetorical pattern
- `human_email_04` scores ≥80 (gold standard sample — if this fails, detector is fundamentally broken)
- 8+ of 10 borderline samples land within their `expected_range`

### Between Phase 1 and Phase 2 — Deploy detector (you do manually)

- Use the Dockerfile Claude Code generated in Phase 1
- Deploy to Hostinger VPS using existing FC patterns
- Note the detector URL (e.g. `https://detector.fascinatecopy.io`)
- See `deployment_notes.md` for specifics

### Phase 2 — Next.js + loop + frontend (Claude Code, ~3-5 hrs)

1. Open `prompts/claude_code_kickoff_phase2.md`
2. Replace the `{{DETECTOR_URL}}` placeholder with your deployed URL
3. Copy the prompt block, paste into Claude Code
4. Wait at checkpoint, test the flow end-to-end

**Phase 2 success criteria**:
- Loop works against deployed detector with all 5 platforms
- Frontend streams attempts live via SSE
- Supabase records sessions and attempts correctly
- Vercel deploy is password-protected and reachable by the team
- Returns best attempt on max_attempts (not last)

### After Phase 2 — Team internal review

- Jon, Julia, Robert each run 5 real messages through it
- Capture which messages converge vs fail
- Tune detector severities or rewriter prompts based on real usage
- Document tunings as commits to the configs

## Environment variables required

| Variable | Used in | Source |
|---|---|---|
| `ANTHROPIC_API_KEY` | Phase 2 Next.js route | FC Anthropic console |
| `DETECTOR_URL` | Phase 2 Next.js route | Deployed VPS URL from inter-phase deploy |
| `SUPABASE_URL` | Phase 2 Next.js route | Supabase project settings |
| `SUPABASE_SERVICE_ROLE_KEY` | Phase 2 Next.js route (server-side) | Supabase project settings |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Phase 2 frontend (if direct client calls) | Supabase project settings |
| `MAX_ATTEMPTS` | Phase 2 Next.js route | Config; default 5 |
| `REWRITER_MODEL` | Phase 2 Next.js route | Config; default `claude-sonnet-4-6` |

## Calibration set summary

Final state: **50/50 populated, COMPLETE_V1.**

- 20 AI samples (Claude-generated, should all fail their platform thresholds)
- 20 human samples — 7 real public (4 Reddit + 3 Jon LinkedIn posts) + 13 fresh writes in FC team voice
- 10 borderline samples (5 lightly-edited AI + 5 polished human)

Per-platform: 4 AI + 4 human + 2 borderline for each of reddit, linkedin, outreach, facebook, email.

The `_meta.critical_calibration_targets` field in the JSON lists the specific samples that act as canaries — the calibration runner should surface these explicitly in its report.

## What's not in V1

Documented future work — do not let Claude Code build any of this in V1:

- ML classifier (e.g. roberta-base-openai-detector) as secondary signal
- Custom UI for managing banned word list
- Per-user analytics dashboard
- Automatic detector severity tuning from real-usage data
- Multi-language support
- API for external (non-team) callers
- Slack/Discord bot wrapper

Each of these is a Phase 3+ candidate to consider after V1 has been used internally for 2-4 weeks.

## Quick troubleshooting

**Phase 1 calibration shows AI samples passing** → detector is missing fundamental tells. Check the banned vocab list config and the structural patterns config. Add severities to the tells that are slipping through.

**Phase 1 calibration shows Jon's LinkedIn posts failing** → structure rules are too aggressive. Soften the burstiness rule for LinkedIn specifically (low variance is normal for structured LinkedIn posts) and reduce em-dash penalty for the LinkedIn platform modifier.

**Phase 1 calibration is fine but Phase 2 loop never converges in 5 attempts** → rewriter prompt isn't getting enough signal from detector issues. Check that the full `issues` array is being formatted and injected into the system prompt, not just the score.

**Loop converges but quality is worse than original** → the rewriter is over-correcting. Lower the threshold by 5 points or strengthen the "preserve voice" rule in the rewriter system prompt.

**Anthropic API errors** → check rate limits, check the model name matches `claude-sonnet-4-6` exactly, check the API key is valid.
