"""OPS-51 calibration runner.

Loads docs/calibration_set.json, scores every populated sample against a running
detector (localhost:8000), prints a colored table + summary stats, flags failed
samples, and saves the full run to calibration/results/run_<timestamp>.json.

Usage:
    1. Start the detector:  uvicorn app.main:app --reload   (from detector/)
    2. Run:                 python calibration/run_calibration.py

The runner FAILS FAST with a clear message if the detector is not reachable.
"""
import json
import sys
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path

DETECTOR_URL = "http://localhost:8000/score"
HEALTH_URL = "http://localhost:8000/health"

HERE = Path(__file__).resolve().parent
DETECTOR_ROOT = HERE.parent
REPO_ROOT = DETECTOR_ROOT.parent
CALIBRATION_SET = REPO_ROOT / "docs" / "calibration_set.json"
RESULTS_DIR = HERE / "results"

# ANSI colors ---------------------------------------------------------------
RESET = "\033[0m"
GREEN = "\033[32m"
YELLOW = "\033[33m"
RED = "\033[31m"
BOLD = "\033[1m"
DIM = "\033[2m"
CLOSE_TOLERANCE = 5  # points outside expected_range still counts as "close"


def _enable_windows_ansi():
    """Enable VT processing so ANSI colors render in Windows terminals."""
    if sys.platform != "win32":
        return
    try:
        import ctypes

        kernel32 = ctypes.windll.kernel32
        # ENABLE_VIRTUAL_TERMINAL_PROCESSING = 0x0004 on STD_OUTPUT_HANDLE (-11)
        kernel32.SetConsoleMode(kernel32.GetStdHandle(-11), 7)
    except Exception:
        pass


def color(text, c):
    return f"{c}{text}{RESET}"


# HTTP ----------------------------------------------------------------------
def _check_service():
    try:
        with urllib.request.urlopen(HEALTH_URL, timeout=3) as resp:
            if resp.status == 200:
                return
    except Exception:
        pass
    print(
        color(
            "\nERROR: detector service is not reachable at "
            "http://localhost:8000.\n",
            RED + BOLD,
        )
    )
    print("Start it first, from the detector/ directory:\n")
    print("    uvicorn app.main:app --reload\n")
    print("then re-run:  python calibration/run_calibration.py\n")
    sys.exit(1)


def score_sample(text, platform):
    payload = json.dumps({"text": text, "platform": platform}).encode("utf-8")
    req = urllib.request.Request(
        DETECTOR_URL, data=payload, headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


# Classification helpers ----------------------------------------------------
def label_kind(label):
    if label == "ai":
        return "ai"
    if label == "human":
        return "human"
    return "borderline"  # borderline_ai_edited / borderline_human_polished


def is_in_range(score, expected_range):
    lo, hi = expected_range
    return lo <= score <= hi


def is_close(score, expected_range):
    lo, hi = expected_range
    return (lo - CLOSE_TOLERANCE) <= score <= (hi + CLOSE_TOLERANCE)


def correctly_handled(kind, score, threshold, in_range):
    """pass? column: is the sample landing on the right side of the line?"""
    if kind == "ai":
        return score < threshold  # AI must be flagged (below threshold)
    if kind == "human":
        return score >= threshold  # human must pass
    return in_range  # borderline: judged by landing in its expected band


# Main ----------------------------------------------------------------------
def main():
    _enable_windows_ansi()

    if not CALIBRATION_SET.exists():
        print(color(f"ERROR: calibration set not found at {CALIBRATION_SET}", RED))
        sys.exit(1)

    _check_service()

    data = json.loads(CALIBRATION_SET.read_text(encoding="utf-8"))
    samples = data.get("samples", [])

    rows = []
    skipped = []
    for s in samples:
        text = s.get("text", "")
        if text == "":  # pending sample - skip per spec (don't fail)
            skipped.append(s.get("id", "?"))
            continue
        result = score_sample(text, s["platform"])
        kind = label_kind(s["label"])
        expected = s["expected_range"]
        score = result["score"]
        threshold = result["threshold"]
        in_range = is_in_range(score, expected)
        rows.append(
            {
                "id": s["id"],
                "label": s["label"],
                "kind": kind,
                "platform": s["platform"],
                "expected_range": expected,
                "score": score,
                "threshold": threshold,
                "passed": result["passed"],
                "in_range": in_range,
                "close": is_close(score, expected),
                "ok": correctly_handled(kind, score, threshold, in_range),
                "issues": result["issues"],
            }
        )

    _print_table(rows, skipped)
    _print_summary(rows, skipped)
    _print_failures(rows)
    _save_results(rows, skipped, data)


def _print_table(rows, skipped):
    print()
    print(color("OPS-51 DETECTOR CALIBRATION", BOLD))
    print(color("=" * 96, DIM))
    header = f"{'id':<24}{'label':<22}{'platform':<11}{'range':<10}{'score':<7}{'in?':<5}{'pass?':<6}"
    print(BOLD + header + RESET)
    print(color("-" * 96, DIM))

    for r in rows:
        rng = f"{r['expected_range'][0]}-{r['expected_range'][1]}"
        # Color the score by how well it landed.
        if r["in_range"]:
            c = GREEN
        elif r["close"]:
            c = YELLOW
        else:
            c = RED
        in_mark = color("yes", GREEN) if r["in_range"] else (
            color("~", YELLOW) if r["close"] else color("no", RED)
        )
        pass_mark = color("OK", GREEN) if r["ok"] else color("FAIL", RED + BOLD)
        line = (
            f"{r['id']:<24}{r['label']:<22}{r['platform']:<11}{rng:<10}"
            f"{color(str(r['score']).ljust(7), c)}"
            f"{in_mark:<14}{pass_mark}"
        )
        print(line)
    print(color("=" * 96, DIM))
    if skipped:
        print(color(f"Skipped {len(skipped)} pending sample(s) (empty text): {', '.join(skipped)}", DIM))


def _pct(num, denom):
    return f"{(100 * num / denom):.0f}%" if denom else "n/a"


def _print_summary(rows, skipped):
    ai = [r for r in rows if r["kind"] == "ai"]
    human = [r for r in rows if r["kind"] == "human"]
    border = [r for r in rows if r["kind"] == "borderline"]

    ai_in = sum(1 for r in ai if r["in_range"])
    human_in = sum(1 for r in human if r["in_range"])
    border_in = sum(1 for r in border if r["in_range"])

    print()
    print(color("SUMMARY", BOLD))
    print(f"  Scored:    {len(rows)} samples ({len(skipped)} skipped)")
    print(f"  AI in expected range:         {ai_in}/{len(ai)}  ({_pct(ai_in, len(ai))})")
    print(f"  Human in expected range:      {human_in}/{len(human)}  ({_pct(human_in, len(human))})")
    print(f"  Borderline in expected range: {border_in}/{len(border)}  ({_pct(border_in, len(border))})")

    # Hard gate: every AI sample must be below its platform threshold.
    ai_pass_as_human = [r for r in ai if not r["ok"]]
    human_fail_as_ai = [r for r in human if not r["ok"]]
    print()
    gate = GREEN + "PASS" if not ai_pass_as_human else RED + BOLD + "FAIL"
    print(f"  Hard gate - all AI below threshold:  {gate}{RESET} "
          f"({len(ai) - len(ai_pass_as_human)}/{len(ai)})")
    gate2 = GREEN + "PASS" if not human_fail_as_ai else RED + BOLD + "FAIL"
    print(f"  Hard gate - all human above threshold: {gate2}{RESET} "
          f"({len(human) - len(human_fail_as_ai)}/{len(human)})")


def _print_failures(rows):
    ai_pass_as_human = [r for r in rows if r["kind"] == "ai" and not r["ok"]]
    human_fail_as_ai = [r for r in rows if r["kind"] == "human" and not r["ok"]]
    border_off = [r for r in rows if r["kind"] == "borderline" and not r["in_range"]]

    if not (ai_pass_as_human or human_fail_as_ai or border_off):
        print()
        print(color("No failed samples. Calibration is clean.", GREEN + BOLD))
        return

    print()
    print(color("FAILED SAMPLES", RED + BOLD))
    print(color("-" * 96, DIM))
    if ai_pass_as_human:
        print(color("AI scoring as human (CRITICAL - missing tells):", RED))
        for r in ai_pass_as_human:
            print(f"  {r['id']:<24} score {r['score']} >= threshold {r['threshold']} ({r['platform']})")
    if human_fail_as_ai:
        print(color("Human scoring as AI (CRITICAL - over-aggressive):", RED))
        for r in human_fail_as_ai:
            print(f"  {r['id']:<24} score {r['score']} < threshold {r['threshold']} ({r['platform']})")
    if border_off:
        print(color("Borderline outside expected range (taste issue):", YELLOW))
        for r in border_off:
            print(f"  {r['id']:<24} score {r['score']} not in {r['expected_range']} ({r['platform']})")


def _save_results(rows, skipped, source):
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    out = RESULTS_DIR / f"run_{stamp}.json"
    payload = {
        "run_at": datetime.now().isoformat(timespec="seconds"),
        "detector_url": DETECTOR_URL,
        "calibration_set": str(CALIBRATION_SET),
        "source_status": source.get("_meta", {}).get("status"),
        "skipped_ids": skipped,
        "summary": {
            "scored": len(rows),
            "skipped": len(skipped),
            "ai_in_range": sum(1 for r in rows if r["kind"] == "ai" and r["in_range"]),
            "ai_total": sum(1 for r in rows if r["kind"] == "ai"),
            "human_in_range": sum(1 for r in rows if r["kind"] == "human" and r["in_range"]),
            "human_total": sum(1 for r in rows if r["kind"] == "human"),
            "borderline_in_range": sum(1 for r in rows if r["kind"] == "borderline" and r["in_range"]),
            "borderline_total": sum(1 for r in rows if r["kind"] == "borderline"),
            "ai_passing_as_human": [r["id"] for r in rows if r["kind"] == "ai" and not r["ok"]],
            "human_failing_as_ai": [r["id"] for r in rows if r["kind"] == "human" and not r["ok"]],
        },
        "rows": rows,
    }
    out.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print()
    print(color(f"Full results saved to: {out}", DIM))


if __name__ == "__main__":
    main()
