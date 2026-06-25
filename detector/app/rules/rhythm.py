"""Rhythm tell (burstiness): stdev of sentence lengths in words.

Low stdev = uniform = AI. High = bursty = human. Skipped for < 4 sentences
(too little signal). Spec: stdev < 4 -> -10, stdev < 2 -> -15.
"""
from statistics import pstdev

from app.text_utils import split_sentences, word_count


def find(text, config=None):
    sentences = split_sentences(text)
    if len(sentences) < 4:
        return []
    lengths = [word_count(s) for s in sentences]
    lengths = [n for n in lengths if n > 0]
    if len(lengths) < 4:
        return []
    std = pstdev(lengths)
    if std < 2:
        severity = 15
        label = "very uniform sentence length"
    elif std < 4:
        severity = 10
        label = "uniform sentence length (low burstiness)"
    else:
        return []
    return [
        {
            "category": "rhythm",
            "tell": f"{label} (stdev {std:.1f} words)",
            "severity": severity,
            "location_hint": None,
            "suggestion": "vary sentence length; drop in a short punchy one and a longer one",
        }
    ]
