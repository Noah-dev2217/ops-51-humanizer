"""Core scoring logic.

Start at 100 (perfectly human), subtract a penalty for every AI tell, apply the
platform modifier, clamp to [0, 100], compare to the platform threshold.

Configs are loaded fresh on every score() call (cheap JSON reads) so the team
can edit banned_vocab.json / structural_patterns.json / platform_rules.json
without redeploying.
"""
import json
from pathlib import Path

from app.rules import platform as platform_rule
from app.rules import punctuation, rhythm, structural, vocab

CONFIG_DIR = Path(__file__).parent / "config"

VOCAB_CAP = 30  # max total points vocab can subtract (anti-runaway, per spec)

PLATFORMS = {"reddit", "linkedin", "outreach", "facebook", "email"}


def _load(name):
    with open(CONFIG_DIR / name, "r", encoding="utf-8") as f:
        return json.load(f)


def score(text, platform):
    """Return the detector response dict for `text` on `platform`."""
    vocab_cfg = _load("banned_vocab.json")
    structural_cfg = _load("structural_patterns.json")
    platform_cfg = _load("platform_rules.json")

    plat_rules = platform_cfg.get("platforms", {}).get(platform, {})
    threshold = int(plat_rules.get("threshold", 70))
    struct_mult = float(plat_rules.get("structural_multiplier", 1.0))
    rhythm_mult = float(plat_rules.get("rhythm_multiplier", 1.0))

    issues = []
    penalty = 0.0

    # 1. Vocab (capped total).
    vocab_issues = vocab.find(text, vocab_cfg)
    vocab_penalty = min(sum(i["severity"] for i in vocab_issues), VOCAB_CAP)
    penalty += vocab_penalty
    issues.extend(vocab_issues)

    # 2. Structural (regex patterns + tricolon), scaled by platform multiplier.
    structural_issues = structural.find(text, structural_cfg)
    for i in structural_issues:
        penalty += i["severity"] * struct_mult
    issues.extend(structural_issues)

    # 3. Punctuation (em-dash density, perfect streak).
    punct_issues = punctuation.find(text)
    penalty += sum(i["severity"] for i in punct_issues)
    issues.extend(punct_issues)

    # 4. Rhythm (burstiness), scaled by platform multiplier.
    rhythm_issues = rhythm.find(text)
    for i in rhythm_issues:
        penalty += i["severity"] * rhythm_mult
    issues.extend(rhythm_issues)

    # 5. Platform modifiers (can add or subtract; negatives surface as issues).
    plat_delta, plat_issues = platform_rule.apply(text, platform, platform_cfg)
    issues.extend(plat_issues)

    raw = 100 - penalty + plat_delta
    final = int(round(max(0, min(100, raw))))

    return {
        "score": final,
        "passed": final >= threshold,
        "threshold": threshold,
        "issues": issues,
    }
