"""Shared text-processing helpers used across rule modules.

Kept deliberately simple (regex/heuristic, no NLP deps) so the detector stays
fast and dependency-light for the Hostinger VPS deploy.
"""
import re

# Straight + curly apostrophes both count as contractions.
_CONTRACTION_RE = re.compile(r"\b\w+['’](?:t|s|re|ve|ll|d|m)\b", re.IGNORECASE)

# Sentence terminator followed by whitespace/end. We also treat newlines as
# boundaries so newline-separated lines (Jon's LinkedIn posts, email sign-offs)
# split into their own "sentences" instead of being glued together.
_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+|\n+")

_WORD_RE = re.compile(r"[A-Za-z][A-Za-z'’-]*")


def split_sentences(text):
    """Split into sentence-ish chunks on terminal punctuation and newlines."""
    parts = _SENTENCE_SPLIT_RE.split(text.strip())
    return [p.strip() for p in parts if p and p.strip()]


def split_paragraphs(text):
    """Paragraphs are separated by a blank line."""
    parts = re.split(r"\n\s*\n", text.strip())
    return [p.strip() for p in parts if p and p.strip()]


def words(text):
    return _WORD_RE.findall(text)


def word_count(text):
    return len(words(text))


def has_contraction(text):
    return bool(_CONTRACTION_RE.search(text))


def count_contractions(text):
    return len(_CONTRACTION_RE.findall(text))


def sentence_index_for_pos(text, pos):
    """1-based index of the sentence containing character offset `pos`.

    Used to build location_hint like 'sentence 2'. We count sentence
    terminators before `pos`; good enough for a human-readable hint.
    """
    prefix = text[:pos]
    # Number of completed sentences before this position.
    terminators = len(re.findall(r"[.!?]\s|\n", prefix))
    return terminators + 1
