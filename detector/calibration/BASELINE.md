# Calibration Baseline — OPS-51 Detector V1

First clean calibration run. This is the regression baseline: any future severity
change must be re-checked against `docs/calibration_set.json` to confirm samples
still land as below. Raw per-run JSON is saved under `calibration/results/`.

Run: `uvicorn app.main:app --reload` then `python calibration/run_calibration.py`.

## Result against the 6 critical calibration targets (from calibration_set.json)

| # | Target | Status |
|---|---|---|
| 1 | All 20 AI samples score below platform threshold | **PASS** (20/20) |
| 2 | Jon's 3 LinkedIn posts (human_linkedin_01–03) pass threshold 65 | **PASS** (90, 80, 80) |
| 3 | Jon's LinkedIn comment (human_linkedin_04) passes | **PASS** (90) |
| 4 | human_email_04 (gold standard) scores 80+ | **PASS** (100) |
| 5 | human_facebook_03 passes (burstiness handles intentional variance) | **PASS** (100) |
| 6 | 8+ of 10 borderline samples land within expected_range | **MISS** (0/10) |

## Hard gates

- **All AI below threshold: PASS (20/20).**
- **All human above threshold: PASS (20/20).** Every Jon sample (LinkedIn,
  outreach, facebook, email) clears its threshold. Tightest margin is
  `human_outreach_01` at 73 vs threshold 70.

## Score distribution

- AI: 17–69, all under their platform thresholds (75/65/70/70/65).
- Human: 73–100, all over threshold.
- Clean separation between the AI and human bands — the tool does its job:
  flag AI, pass humans (including the founder voice we humanize toward).

## The borderline miss (0/10) — why, and it is expected

Borderline samples were constructed two ways:

- **`borderline_ai_edited` (5):** AI text that was deliberately roughed up —
  lowercased, fragmented, obvious tells removed. By construction they have
  almost no surface tells left. `borderline_outreach_01`, `borderline_email_01`,
  `borderline_reddit_01` produce **zero** tells; they are indistinguishable from
  casual human writing to a surface-heuristic detector. The reddit/facebook
  lowercase + contraction *bonuses* (+10) even cancel the rhythm penalty.
- **`borderline_human_polished` (5):** genuine clean human writing whose
  expected band (65–88) overlaps almost exactly with where real humans land
  (75–95). There is no surface signal that separates "polished human" from
  "real human."

A tell-based detector is **bimodal**: tells present → low score, tells absent →
high score. It does not produce the smooth middle-ground gradient the borderline
bands ask for. Closing this safely is not possible by adding more tells (these
samples have none) and is not safe to force with a blanket "too-clean" penalty —
that would pull real human samples (several sit at 88–100, one at 73) below
their thresholds and break the human gate.

This is the exact limitation the architecture anticipates: heuristic-only in V1,
with an ML classifier (e.g. `roberta-base-openai-detector`) earmarked as a v1.1
*second* signal precisely for the middle ground. See OPS-51_build_plan.md
"Open implementation questions → ML detector as secondary signal."

### Options for the borderline band (decision for review)

1. **Accept V1 as-is.** The tool's job — flag AI, pass humans — is done cleanly.
   Borderline precision waits for the v1.1 ML second signal.
2. **Re-range / re-label the borderline set.** Several borderline expected bands
   overlap the human band; some may be better labeled human, or their ranges
   widened to reflect what a heuristic detector can actually resolve.
3. **Revisit the no-ML decision early** if borderline precision matters for V1.

### DECISION (2026-06-25): Option 1 — accept V1 as-is

The two hard gates pass (20/20 AI flagged, 20/20 human pass), which is what
makes the detector usable. The 0/10 borderline result is an expected property of
a heuristic, tell-based detector — the borderline expected_ranges overlap the
human band, so there is no surface signal to separate them. We are NOT changing
the detector (that would risk the passing gates) and NOT re-ranging the set
(that would just move the regression goalposts). Middle-ground precision is
deferred to the v1.1 ML second signal. Treat the 0/10 borderline number as a
known, accepted limitation — not a regression to chase during future tuning.

## Full scores (this baseline run)

AI (all below threshold): reddit 53/17/53/65 · linkedin 19/50/38/64 ·
outreach 55/55/55/60 · facebook 65/59/69/62 · email 52/62/55/60

Human (all above threshold): reddit 98/88/95/100 · linkedin 90/80/80/90 ·
outreach 73/96/100/95 · facebook 100/100/100/100 · email 90/100/100/100

Borderline (out of range, see above): reddit 100/100 · linkedin 80/100 ·
outreach 100/100 · facebook 90/100 · email 100/90
