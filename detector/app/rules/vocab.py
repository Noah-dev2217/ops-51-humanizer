"""Vocab tells: banned word/phrase list from config.

Each hit subtracts its severity. The TOTAL vocab penalty is capped at 30 by the
scorer (not here) so a keyword-stuffed paragraph can't run the score to zero on
vocab alone. Matching is case-insensitive and word-boundary aware so 'realm'
does not fire inside 'overwhelm'.
"""
import re

from app.text_utils import sentence_index_for_pos

# Cache compiled patterns keyed by the raw term so repeated /score calls don't
# recompile. Configs are reloaded each request but the term strings are stable.
_PATTERN_CACHE = {}


def _compile(term):
    cached = _PATTERN_CACHE.get(term)
    if cached is None:
        # \b doesn't work around terms with leading/trailing apostrophes or
        # spaces, so anchor on non-word boundaries we control.
        cached = re.compile(r"(?<!\w)" + re.escape(term) + r"(?!\w)", re.IGNORECASE)
        _PATTERN_CACHE[term] = cached
    return cached


def find(text, config):
    issues = []
    for entry in config.get("terms", []):
        term = entry["term"]
        match = _compile(term).search(text)
        if not match:
            continue
        issues.append(
            {
                "category": "vocab",
                "tell": term,
                "severity": int(entry["severity"]),
                "location_hint": f"sentence {sentence_index_for_pos(text, match.start())}",
                "suggestion": entry.get("suggestion", ""),
            }
        )
    return issues
