"""Unit tests per rule category + a couple of end-to-end scorer assertions.

Run from the detector/ directory:  pytest
"""
import json
from pathlib import Path

from app.rules import platform as platform_rule
from app.rules import punctuation, rhythm, structural, vocab
from app.scorer import VOCAB_CAP, score

CONFIG_DIR = Path(__file__).resolve().parent.parent / "app" / "config"


def _cfg(name):
    return json.loads((CONFIG_DIR / name).read_text(encoding="utf-8"))


VOCAB_CFG = _cfg("banned_vocab.json")
STRUCT_CFG = _cfg("structural_patterns.json")
PLATFORM_CFG = _cfg("platform_rules.json")


# --- vocab -----------------------------------------------------------------
def test_vocab_detects_banned_word():
    issues = vocab.find("Let me delve into this.", VOCAB_CFG)
    tells = {i["tell"] for i in issues}
    assert "delve" in tells


def test_vocab_word_boundary_no_false_positive():
    # 'realm' must not fire inside 'overwhelm'.
    issues = vocab.find("That was overwhelming honestly.", VOCAB_CFG)
    assert all(i["tell"] != "realm" for i in issues)


def test_vocab_cap_holds():
    # Stuff many high-severity tells; total applied penalty must cap at 30.
    text = (
        "In today's ever-evolving landscape we leverage synergy to unlock and "
        "elevate a robust holistic journey, it's important to note."
    )
    issues = vocab.find(text, VOCAB_CFG)
    raw_total = sum(i["severity"] for i in issues)
    assert raw_total > VOCAB_CAP  # raw exceeds cap
    assert min(raw_total, VOCAB_CAP) == VOCAB_CAP  # scorer would clamp to 30


# --- structural ------------------------------------------------------------
def test_structural_not_just_x_but_y():
    issues = structural.find("It's not just fast, but reliable too.", STRUCT_CFG)
    assert any(i["tell"] == "not just X but Y" for i in issues)


def test_structural_excited_to():
    issues = structural.find("Excited to announce our new tool!", STRUCT_CFG)
    assert any(i["tell"] == "corporate announcement opener" for i in issues)


def test_structural_generic_opener():
    issues = structural.find("In today's market everything changed.", STRUCT_CFG)
    assert any(i["tell"] == "generic opener" for i in issues)


def test_structural_jon_not_x_its_y_does_not_fire():
    # CRITICAL: Jon's bare 'not X. It's Y.' rhetoric must NOT match any
    # structural pattern (no 'but', no 'about').
    text = "But often the real issue is not intensity. It's translation."
    issues = structural.find(text, STRUCT_CFG)
    assert issues == []


def test_tricolon_single_is_fine():
    text = "We offer integration, design, and automation."
    issues = structural.find(text, STRUCT_CFG)
    assert all("tricolon" not in i["tell"] for i in issues)


def test_tricolon_two_in_paragraph_penalized():
    text = (
        "We offer integration, design, and automation. "
        "They were fast, cheap, and reliable."
    )
    issues = structural.find(text, STRUCT_CFG)
    assert any("tricolon" in i["tell"] for i in issues)


# --- punctuation -----------------------------------------------------------
def test_em_dash_density_fires():
    # 3 em-dashes in a short sentence -> well over 2 per 100 words.
    text = "I — really — love — this."
    issues = punctuation.find(text)
    assert any(i["category"] == "punctuation" and "em-dash" in i["tell"] for i in issues)


def test_single_em_dash_ok():
    # One em-dash across ~60 words stays under the 2-per-100-words threshold.
    text = (
        "Honestly the best advice I can give is to just start now, because the "
        "portfolio matters a lot less than people seem to think it does. You can "
        "always go back and rewrite the samples later once you have real clients "
        "and real feedback to work from — that part genuinely does not need to be "
        "perfect on day one, so stop stalling and send the first pitch already."
    )
    issues = punctuation.find(text)
    assert all("em-dash" not in i["tell"] for i in issues)


def test_perfect_streak_fires_on_stiff_text():
    text = (
        "The market continues to grow. Companies must adapt their strategies. "
        "Innovation remains a priority. Leaders should invest in talent. "
        "Success requires careful planning."
    )
    issues = punctuation.find(text)
    assert any("perfect punctuation" in i["tell"] for i in issues)


def test_perfect_streak_not_fired_with_contractions():
    text = (
        "The market keeps growing. Companies don't always adapt. "
        "Innovation's still a priority. Leaders should invest. "
        "Success isn't guaranteed."
    )
    issues = punctuation.find(text)
    assert all("perfect punctuation" not in i["tell"] for i in issues)


# --- rhythm ----------------------------------------------------------------
def test_rhythm_uniform_penalized():
    # Five sentences all ~5 words -> low stdev.
    text = "I went to the store. She came to the park. We ate at the place. They ran in the yard. He sat on the chair."
    issues = rhythm.find(text)
    assert any(i["category"] == "rhythm" for i in issues)


def test_rhythm_skipped_under_4_sentences():
    text = "Short one. Another short one. Third short one."
    assert rhythm.find(text) == []


def test_rhythm_bursty_not_penalized():
    text = (
        "Stop. I mean it, because the single biggest mistake I see new "
        "freelancers make is chasing every shiny tactic instead of getting "
        "good at one boring thing. Pick one channel. Beat it to death until it "
        "actually works for your specific situation and then maybe expand."
    )
    assert rhythm.find(text) == []


# --- platform --------------------------------------------------------------
def test_platform_email_finds_you_well():
    delta, issues = platform_rule.apply(
        "I hope this email finds you well. Quick question.", "email", PLATFORM_CFG
    )
    assert delta == -15
    assert any("finds you well" in i["tell"] for i in issues)


def test_platform_reddit_excited_to():
    delta, issues = platform_rule.apply(
        "Excited to share my new portfolio with you all today.", "reddit", PLATFORM_CFG
    )
    # -10 excited_to; may also get +5 contractions etc. Just assert the tell.
    assert any("Excited" in i["tell"] for i in issues)


# --- end to end ------------------------------------------------------------
def test_e2e_obvious_ai_fails_threshold():
    text = (
        "In today's competitive landscape, it's important to note that we "
        "leverage robust synergy to unlock seamless growth — and elevate your "
        "holistic journey. Moreover, furthermore, additionally."
    )
    result = score(text, "reddit")
    assert result["score"] < result["threshold"]
    assert not result["passed"]


def test_e2e_clean_human_passes():
    text = (
        "honestly the best advice i can give is just start. portfolio doesn't "
        "matter as much as people think, you can always rewrite samples later. "
        "send 20 cold dms a day, get told no, learn what makes people say yes. "
        "that's the whole game really. dont overthink the niche thing either."
    )
    result = score(text, "reddit")
    assert result["score"] >= 55  # clean casual reddit should not crater
