# Claude Code Kickoff Prompt — OPS-51 Phase 1

## How to use this file

1. Create a fresh project directory: `mkdir ops-51-humanizer && cd ops-51-humanizer && git init`
2. Make a `docs/` folder and drop in the three reference files:
   - `docs/OPS-51_build_plan.md`
   - `docs/calibration_set.json`
   - `docs/calibration_collection_guide.md`
3. Start Claude Code in that directory: `claude`
4. Paste the prompt below as your first message.
5. When it stops at the checkpoint, review the calibration table BEFORE saying "continue" or moving to Phase 2.

---

## The prompt (paste this whole block into Claude Code)

```
We're building OPS-51, the FascinateCopy AI Humanizer Loop. The full architecture and spec are in docs/OPS-51_build_plan.md. Read that file first. Then read docs/calibration_set.json and docs/calibration_collection_guide.md so you know what calibration looks like.

ARCHITECTURE DECISIONS ALREADY MADE — do not re-decide these:
- Heuristic detector only (no ML classifier in V1)
- Detector = Python FastAPI service, will deploy to Hostinger VPS later
- Loop logic lives in Next.js (Phase 2, not this task)
- Supabase for storage (Phase 2)
- No n8n

THIS TASK SCOPE — Phase 1 only:
Build the Python FastAPI detector service and a standalone calibration runner. That's it. Do NOT scaffold the Next.js app. Do NOT touch Supabase. Do NOT write the loop. Stop at the checkpoint defined below.

DELIVERABLES FOR THIS PHASE:

1. Python project structure at /detector:
   detector/
     ├── app/
     │   ├── __init__.py
     │   ├── main.py              # FastAPI app, /score endpoint
     │   ├── scorer.py            # core scoring logic
     │   ├── rules/
     │   │   ├── __init__.py
     │   │   ├── vocab.py         # banned vocab + platform-specific words
     │   │   ├── structural.py    # regex patterns
     │   │   ├── punctuation.py   # em-dash density, perfect punctuation
     │   │   ├── rhythm.py        # burstiness / sentence length variance
     │   │   └── platform.py      # per-platform modifiers
     │   └── config/
     │       ├── banned_vocab.json     # editable list, severity per word
     │       ├── structural_patterns.json
     │       └── platform_rules.json   # thresholds + modifiers per platform
     ├── tests/
     │   └── test_rules.py        # unit tests per rule category
     ├── calibration/
     │   ├── run_calibration.py   # loads calibration_set.json, hits /score, prints table
     │   └── results/             # calibration runs saved here as timestamped JSON
     ├── requirements.txt         # fastapi, uvicorn, pydantic, pytest
     ├── README.md                # how to run, how to add new rules
     └── Dockerfile               # for later VPS deploy

2. The /score endpoint must accept:
   {"text": "...", "platform": "reddit|linkedin|outreach|facebook|email"}
   And return the exact schema specified in OPS-51_build_plan.md section "Detector API".
   The issues array is critical — it's what Phase 2 will feed back into the rewriter prompt. Each issue needs category, tell, severity, location_hint (optional), and suggestion.

3. Implement the full ruleset from the spec:
   - Vocab tells (banned word list from config, capped at -30 total to avoid runaway)
   - Structural patterns (regex from config)
   - Punctuation tells (em-dash density >2 per 100 words, perfect punctuation streak detection)
   - Rhythm/burstiness (sentence length stdev, skip if <4 sentences)
   - Tricolon detection (per paragraph)
   - Platform modifiers per the spec table

4. Configs as JSON files, NOT hardcoded constants. The team will edit banned_vocab.json regularly without redeploying. Reload on each /score request (cheap).

5. The calibration runner:
   - Loads docs/calibration_set.json
   - Hits /score for each sample (assume FastAPI running on localhost:8000)
   - Builds a table: id | label | platform | expected_range | actual_score | in_range? | pass?
   - Prints to terminal with color (green if in_range, yellow if close, red if off)
   - Saves full results as calibration/results/run_YYYYMMDD_HHMMSS.json
   - Computes summary stats: % AI samples scoring in expected range, % human samples scoring in expected range, % borderline scoring in expected range
   - Notes any FAILED samples (AI scoring as human, or human scoring as AI) explicitly at the bottom

6. README.md must cover:
   - How to install (pip install -r requirements.txt)
   - How to run the service (uvicorn app.main:app --reload)
   - How to run calibration (python calibration/run_calibration.py)
   - How to add a new banned word (edit JSON, no code change)
   - How to add a new structural pattern (edit JSON, no code change)

NOTES ON THE CALIBRATION SET:
The calibration set is at V1 PARTIAL state — 37 of 50 samples are populated. Pending samples have empty "text" fields and should be SKIPPED by the calibration runner (filter on sample["text"] != ""). The remaining 13 will be added later. Don't fail if text is empty, just skip with a note in the report.

CRITICAL CALIBRATION TARGETS — pay attention to these specifically:
- All 20 AI samples MUST score below their platform threshold. If any score as passing, the detector is missing fundamental tells.
- The 3 LinkedIn samples from "linkedin_public_jon_carlos_okstad" MUST pass the LinkedIn threshold of 65. Jon is the FC founder and his voice IS what we want to humanize toward. If the detector flags Jon's voice as AI, the structure heuristics are too aggressive on LinkedIn specifically — soften them.
- Borderline samples should land WITHIN their expected_range, not way above or way below. If they cluster too tight (all near threshold) or split too binary (all near 30 or 90), the detector lacks taste in the middle ground.

STOP CONDITION — checkpoint before Phase 2:
After the detector is built and the calibration runner produces its first report, STOP. Print the calibration table and summary stats. Do NOT proceed to Next.js scaffolding, do NOT touch Supabase, do NOT build the loop. Wait for me to review the calibration results.

If calibration shows problems (AI samples passing, Jon's posts failing, borderlines wildly off), iterate on the detector rules and re-run calibration. Don't move to Phase 2 until calibration is clean.

Start by reading the three docs files, then propose the implementation plan back to me (file structure + which rule you'll implement first + what tests you'll write). I'll confirm before you write code.
```

---

## What "calibration is clean" means before Phase 2

You should not greenlight Phase 2 (Next.js + Supabase + loop) until:

- All 20 AI samples score below their platform threshold (zero false negatives on obvious AI)
- All 7 human samples score above their platform threshold (zero false positives on obvious humans)
- All 3 Jon LinkedIn posts specifically pass the LinkedIn threshold of 65
- At least 8 of 10 borderline samples land within their expected_range

If you can't hit those, the detector needs more tuning before any UI work. The frontend on top of a broken detector is wasted effort.

---

## After Phase 1, the Phase 2 kickoff prompt will cover

- Next.js 14 App Router project at /web
- Supabase schema + client setup
- /api/humanize route with the loop logic
- Streaming attempts via SSE
- Frontend page (paste box, dropdown, output, history)
- Vercel deploy with password protection

You'll send a separate kickoff for Phase 2 once Phase 1 calibration is clean. Don't try to bundle them.
