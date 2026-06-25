"""Punctuation tells: em-dash density + perfect-punctuation streak."""
import re

from app.text_utils import has_contraction, split_sentences, word_count

# True em-dash (U+2014) and en-dash (U+2013). We deliberately do NOT count the
# ASCII double-hyphen '--' or spaced hyphen ' - ' because humans use those
# casually (see human_reddit_04 '--' and borderline_outreach_01 ' - ').
_EM_DASH_RE = re.compile(r"[—–]")

# A "complete" sentence for the perfect-streak heuristic: ends in terminal
# punctuation and has at least 4 words (fragments are a human signal).
_TERMINAL_RE = re.compile(r"[.!?][\"'’)]*$")


def _em_dash_issue(text):
    wc = word_count(text)
    if wc == 0:
        return None
    dashes = len(_EM_DASH_RE.findall(text))
    density = dashes / wc * 100
    if density > 2:
        return {
            "category": "punctuation",
            "tell": f"em-dash density ({dashes} em-dashes in {wc} words, >2 per 100)",
            "severity": 10,
            "location_hint": None,
            "suggestion": "AI overuses em-dashes; keep at most one, use periods or commas",
        }
    return None


def _perfect_streak_issue(text):
    """No contractions + every sentence complete (no fragments) across 5+
    sentences -> -12. Real writing has friction. Comma-splice detection is
    omitted in V1; absence of contractions + absence of fragments is the
    dominant signal and avoids false positives on casual human writing.
    """
    sentences = split_sentences(text)
    if len(sentences) < 5:
        return None
    if has_contraction(text):
        return None
    # If any sentence is a fragment (short or missing terminal punctuation),
    # the writing has friction -> not a perfect streak.
    for s in sentences:
        if word_count(s) < 4 or not _TERMINAL_RE.search(s):
            return None
    return {
        "category": "punctuation",
        "tell": "perfect punctuation (no contractions, no fragments across 5+ sentences)",
        "severity": 12,
        "location_hint": None,
        "suggestion": "add friction: a contraction, a fragment, a short punchy line",
    }


def find(text, config=None):
    issues = []
    for maybe in (_em_dash_issue(text), _perfect_streak_issue(text)):
        if maybe:
            issues.append(maybe)
    return issues
