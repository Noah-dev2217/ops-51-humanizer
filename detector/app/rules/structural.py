"""Structural tells: regex patterns from config + tricolon overuse.

Patterns are intentionally narrow (see structural_patterns.json comment). The
tricolon check ('X, Y, and Z') is handled here too because it is structural and
needs paragraph awareness.
"""
import re

from app.text_utils import sentence_index_for_pos, split_paragraphs

_FLAG_MAP = {"IGNORECASE": re.IGNORECASE, "MULTILINE": re.MULTILINE}

_PATTERN_CACHE = {}

# "X, Y, and Z" comma-tricolon. Items can be multi-word. Requires the literal
# 'and' (or 'or') joining the third item. Sentence-form parallelism like
# "Care about the person. Care about the clarity." does NOT match (no commas),
# which is what keeps the FC founder voice from tripping this.
_TRICOLON_RE = re.compile(
    r"\b[\w'’-]+(?:\s+[\w'’-]+){0,3},\s+[\w'’-]+(?:\s+[\w'’-]+){0,3},\s+(?:and|or)\s+[\w'’-]+",
    re.IGNORECASE,
)


def _compile(entry):
    key = entry["pattern"]
    cached = _PATTERN_CACHE.get(key)
    if cached is None:
        flags = 0
        for name in entry.get("flags", []):
            flags |= _FLAG_MAP.get(name, 0)
        cached = re.compile(entry["pattern"], flags)
        _PATTERN_CACHE[key] = cached
    return cached


def _pattern_issues(text, config):
    issues = []
    for entry in config.get("patterns", []):
        match = _compile(entry).search(text)
        if not match:
            continue
        issues.append(
            {
                "category": "structure",
                "tell": entry["tell"],
                "severity": int(entry["severity"]),
                "location_hint": f"sentence {sentence_index_for_pos(text, match.start())}",
                "suggestion": entry.get("suggestion", ""),
            }
        )
    return issues


def _tricolon_issues(text):
    """>1 tricolon in a single paragraph -> -8 per extra (per spec)."""
    issues = []
    for p_idx, para in enumerate(split_paragraphs(text), start=1):
        count = len(_TRICOLON_RE.findall(para))
        if count > 1:
            extra = count - 1
            issues.append(
                {
                    "category": "structure",
                    "tell": f"tricolon overuse ({count} 'X, Y, and Z' lists in one paragraph)",
                    "severity": 8 * extra,
                    "location_hint": f"paragraph {p_idx}",
                    "suggestion": "keep at most one list-of-three per paragraph; rephrase the rest",
                }
            )
    return issues


def find(text, config):
    return _pattern_issues(text, config) + _tricolon_issues(text)
