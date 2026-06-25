# OPS-51 Detector

Heuristic AI-tell detector for the FascinateCopy humanizer loop. A FastAPI
service that scores a draft (0–100, higher = more human) against a platform
threshold and returns a list of specific `issues` for the rewriter to fix.

This is **Phase 1 only**: the detector service + a standalone calibration
runner. No Next.js, no Supabase, no loop yet.

## Layout

```
detector/
  app/
    main.py            FastAPI app, POST /score + GET /health
    scorer.py          pipeline: 100 - penalties +/- platform modifier, clamp [0,100]
    text_utils.py      shared sentence/word/contraction helpers
    rules/
      vocab.py         banned word/phrase list (capped at -30 total)
      structural.py    regex patterns + tricolon overuse
      punctuation.py   em-dash density + perfect-punctuation streak
      rhythm.py        sentence-length burstiness (stdev)
      platform.py      per-platform modifiers
    config/
      banned_vocab.json        editable word list (severity + suggestion)
      structural_patterns.json editable regex patterns
      platform_rules.json      thresholds + modifier deltas per platform
  tests/test_rules.py  unit tests per rule category + e2e
  calibration/
    run_calibration.py colored calibration table vs docs/calibration_set.json
    results/           timestamped run JSON saved here
  requirements.txt
  Dockerfile
```

## Install

From the `detector/` directory:

```bash
pip install -r requirements.txt
```

(Use a virtualenv if you like: `python -m venv .venv` then activate it first.)

## Run the service

```bash
uvicorn app.main:app --reload
```

Serves on `http://localhost:8000`. Interactive docs at `http://localhost:8000/docs`.

### Score a draft

```bash
curl -X POST http://localhost:8000/score \
  -H "Content-Type: application/json" \
  -d '{"text": "In today'\''s landscape we leverage synergy to unlock growth.", "platform": "reddit"}'
```

Response:

```json
{
  "score": 62,
  "passed": false,
  "threshold": 75,
  "issues": [
    {"category": "vocab", "tell": "leverage", "severity": 5,
     "location_hint": "sentence 1", "suggestion": "use 'use'"},
    {"category": "structure", "tell": "generic opener", "severity": 12,
     "location_hint": "sentence 1", "suggestion": "open with the actual point, not a frame"}
  ]
}
```

`platform` must be one of: `reddit`, `linkedin`, `outreach`, `facebook`, `email`.

The `issues` array is the important output — Phase 2 feeds it into the rewriter
prompt so Claude knows exactly what to fix.

## Run the tests

```bash
pytest
```

## Run calibration

1. Start the service in one terminal: `uvicorn app.main:app --reload`
2. In another terminal (from `detector/`): `python calibration/run_calibration.py`

It loads `docs/calibration_set.json`, scores every populated sample (empty
`text` fields are skipped with a note), prints a colored table
(`id | label | platform | range | score | in? | pass?`), summary stats
(% AI / human / borderline in expected range), an explicit **FAILED SAMPLES**
section, and saves the full run to `calibration/results/run_<timestamp>.json`.

If the detector isn't running, the runner fails fast with a clear message.

## Tuning the detector (no code changes)

All three config files are plain JSON, reloaded on **every** `/score` request,
so edits take effect immediately — no restart, no redeploy.

### Add a banned word

Edit `app/config/banned_vocab.json`, append to `terms`:

```json
{ "term": "circle back", "severity": 5, "suggestion": "say 'follow up' or just follow up" }
```

- `severity` is the points subtracted (3 = mild, 8 = egregious).
- Matching is case-insensitive and word-boundary aware (so `realm` won't fire
  inside `overwhelm`). Multi-word phrases are fine; keep them lowercase.
- Total vocab penalty is capped at **-30** (in `scorer.py`) so keyword-stuffed
  text can't bottom out on vocab alone.

### Add a structural pattern

Edit `app/config/structural_patterns.json`, append to `patterns`:

```json
{
  "pattern": "\\bdrop your thoughts below\\b",
  "severity": 12,
  "tell": "engagement bait",
  "suggestion": "cut the 'comment below' CTA",
  "flags": ["IGNORECASE"]
}
```

- `pattern` is a Python `re` regex (escape backslashes in JSON).
- `flags` is a list of `IGNORECASE` / `MULTILINE`.
- **Keep patterns narrow.** Broad rhetorical shapes like a bare `not X. It's Y.`
  are deliberately *not* matched because they also describe the FC founder voice
  (see `human_linkedin_04` in the calibration set). A pattern that flags Jon's
  posts as AI is too aggressive.

### Tune thresholds / platform modifiers

Edit `app/config/platform_rules.json`:

- `threshold` — the pass mark per platform.
- `modifiers[].delta` — points added (bonus) or subtracted (tell) for each
  platform-specific check. Positive deltas are bonuses and are not surfaced as
  issues; negative deltas are surfaced for the rewriter. The detection logic for
  each modifier `id` lives in `app/rules/platform.py`.
- `structural_multiplier` / `rhythm_multiplier` — scale those rule categories
  for one platform (1.0 = no change). Lower them only if a platform's genuine
  human voice starts failing.

## Scoring model (summary)

Start at 100. Subtract:

| Category | Rule | Penalty |
|---|---|---|
| Vocab | banned word/phrase | per-term, **capped -30 total** |
| Structure | regex pattern | -6 to -18 each |
| Structure | tricolon (`X, Y, and Z`) | -8 per extra past 1 per paragraph |
| Punctuation | em-dash density > 2 / 100 words | -10 |
| Punctuation | perfect streak (no contractions/fragments, 5+ sentences) | -12 |
| Rhythm | sentence-length stdev < 4 (< 2) | -10 (-15), skipped under 4 sentences |
| Platform | per-platform modifiers | see table in `platform_rules.json` |

Then apply the platform modifier, clamp to `[0, 100]`, and compare to the
platform threshold for `passed`.

## Deploy (later)

```bash
docker build -t ops51-detector .
docker run -p 8000:8000 ops51-detector
```

Mount a volume over `/app/app/config` to hot-edit the JSON configs on the VPS
without rebuilding the image.
