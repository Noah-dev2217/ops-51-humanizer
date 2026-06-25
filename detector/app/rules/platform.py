"""Per-platform modifiers.

Detection logic lives here keyed by modifier `id`; the delta and threshold are
config-driven (platform_rules.json) so the team can retune without code. Each
detector takes the text and returns True if the tell is present.

Positive deltas (bonuses) adjust the score but are NOT surfaced as issues -
they're rewards, not things to fix. Negative deltas ARE surfaced so the
rewriter knows what to fix.
"""
import re

from app.text_utils import has_contraction, split_sentences, words

_GENERIC_OPENERS = [
    "hope you're well",
    "hope you're doing well",
    "hope you are well",
    "hope this finds you well",
    "i came across",
    "i wanted to reach out",
    "i noticed your",
    # Added during calibration - templated cold-outreach openers. Checked
    # against Jon's human outreach samples (none use these phrasings).
    "suggested i reach out",
    "i understand you're",
    "following up on my previous",
    "to recap",
]


def _title_case_opener(text):
    sents = split_sentences(text)
    if not sents:
        return False
    first_words = words(sents[0])
    if len(first_words) < 3:
        return False
    capped = sum(1 for w in first_words if w[:1].isupper())
    return capped / len(first_words) >= 0.6


def _lowercase_start(text):
    stripped = text.lstrip()
    return bool(stripped) and stripped[0].islower()


def _contractions(text):
    return has_contraction(text)


def _excited_to(text):
    return bool(re.search(r"\bexcited to\b", text, re.IGNORECASE))


def _heres_what_i_learned(text):
    return bool(re.search(r"here'?s what i learned", text, re.IGNORECASE))


def _no_specific_detail(text):
    # No digit anywhere = no concrete number. Cheap proxy for "no specific."
    return not re.search(r"\d", text)


def _generic_opener(text):
    low = text.lower()
    return any(opener in low for opener in _GENERIC_OPENERS)


def _email_finds_you_well(text):
    return bool(re.search(r"hope this email finds you well", text, re.IGNORECASE))


def _no_personalization(text):
    # Disabled by default (delta 0 in config) - reliable detection is hard in
    # V1 and a naive version penalizes specific-but-numberless human outreach.
    return not re.search(r"\d", text)


_DETECTORS = {
    "title_case_opener": _title_case_opener,
    "lowercase_start": _lowercase_start,
    "contractions": _contractions,
    "excited_to": _excited_to,
    "heres_what_i_learned": _heres_what_i_learned,
    "no_specific_detail": _no_specific_detail,
    "generic_opener": _generic_opener,
    "email_finds_you_well": _email_finds_you_well,
    "no_personalization": _no_personalization,
}


def apply(text, platform, config):
    """Return (score_delta, issues) for the given platform.

    score_delta is the summed modifier deltas (can be + or -). issues contains
    only the negative tells, formatted for the issues array.
    """
    platforms = config.get("platforms", {})
    rules = platforms.get(platform)
    if rules is None:
        return 0, []

    delta_total = 0
    issues = []
    for mod in rules.get("modifiers", []):
        detector = _DETECTORS.get(mod["id"])
        if detector is None:
            continue
        if not detector(text):
            continue
        delta = int(mod.get("delta", 0))
        if delta == 0:
            continue
        delta_total += delta
        if delta < 0:
            issues.append(
                {
                    "category": "platform",
                    "tell": mod.get("tell") or mod["id"],
                    "severity": -delta,
                    "location_hint": None,
                    "suggestion": mod.get("suggestion", ""),
                }
            )
    return delta_total, issues
