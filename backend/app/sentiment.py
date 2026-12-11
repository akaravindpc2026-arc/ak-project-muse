"""Transparent lexicon sentiment scoring.

This is deliberately simple and explainable: every score can be traced to
words in the lists below. It is NOT the trained model from the original
project, and results should be presented as a demo, not research findings.
"""
from __future__ import annotations

import math
import re

POSITIVE = {
    "amazing": 2.4, "awesome": 2.4, "best": 2.2, "brilliant": 2.4,
    "clean": 1.2, "clear": 1.2, "comfortable": 1.4, "enjoy": 1.8,
    "excellent": 2.6, "fantastic": 2.5, "friendly": 1.8, "good": 1.6,
    "great": 2.2, "helpful": 1.9, "improved": 1.5, "love": 2.4,
    "loved": 2.4, "modern": 1.1, "nice": 1.4, "organised": 1.3,
    "organized": 1.3, "perfect": 2.6, "quick": 1.1, "recommend": 1.7,
    "spacious": 1.2, "supportive": 1.9, "useful": 1.5, "welcoming": 1.7,
    "wonderful": 2.5,
}
NEGATIVE = {
    "awful": 2.5, "bad": 1.8, "boring": 1.6, "broken": 2.0,
    "confusing": 1.7, "crowded": 1.3, "delayed": 1.5, "dirty": 1.9,
    "difficult": 1.4, "disappointed": 2.1, "expensive": 1.4,
    "frustrating": 2.1, "horrible": 2.6, "late": 1.2, "noisy": 1.4,
    "poor": 1.9, "problem": 1.5, "problems": 1.5, "rude": 2.0,
    "slow": 1.4, "terrible": 2.6, "unhelpful": 2.0, "uncomfortable": 1.7,
    "worst": 2.6,
}
NEGATORS = {"not", "no", "never", "isn't", "wasn't", "don't", "doesn't", "can't", "cannot"}
INTENSIFIERS = {"very": 1.4, "really": 1.3, "extremely": 1.6, "so": 1.2, "quite": 1.15}

CATEGORY_KEYWORDS = {
    "Teaching": ["teacher", "teaching", "lecture", "lecturer", "class", "professor", "course"],
    "Facilities": ["library", "lab", "classroom", "building", "wifi", "facility", "facilities", "room"],
    "Food & Housing": ["food", "canteen", "hostel", "dorm", "cafeteria", "meal", "housing"],
    "Support": ["support", "staff", "admin", "office", "helpdesk", "advisor", "service"],
    "Campus Life": ["campus", "club", "event", "friends", "sports", "community", "festival"],
}


def tokenize(text: str) -> list[str]:
    return re.findall(r"[a-z']+", text.lower())


def predict(text: str) -> dict:
    tokens = tokenize(text)
    score = 0.0
    matched: list[dict] = []
    for i, token in enumerate(tokens):
        weight = 0.0
        polarity = None
        if token in POSITIVE:
            weight, polarity = POSITIVE[token], "positive"
        elif token in NEGATIVE:
            weight, polarity = -NEGATIVE[token], "negative"
        if polarity is None:
            continue
        multiplier = 1.0
        if i > 0 and tokens[i - 1] in INTENSIFIERS:
            multiplier *= INTENSIFIERS[tokens[i - 1]]
        negated = any(t in NEGATORS for t in tokens[max(0, i - 3):i])
        if negated:
            multiplier *= -0.9
        contribution = weight * multiplier
        score += contribution
        matched.append({"word": token, "polarity": polarity,
                        "contribution": round(contribution, 2), "negated": negated})

    # Softmax over (positive, neutral, negative) logits derived from the score.
    logits = {"positive": score, "neutral": 0.35 - abs(score) * 0.35, "negative": -score}
    exps = {k: math.exp(v) for k, v in logits.items()}
    total = sum(exps.values())
    probabilities = {k: round(v / total, 4) for k, v in exps.items()}
    label = max(probabilities, key=probabilities.get)  # type: ignore[arg-type]
    return {
        "label": label,
        "confidence": probabilities[label],
        "probabilities": probabilities,
        "score": round(score, 3),
        "matched_words": matched,
        "category": detect_category(tokens),
        "method": "transparent lexicon (demo)",
        "disclaimer": "Demo lexicon prediction, not the original trained model. "
                      "Mixed or sarcastic reviews can be misread.",
    }


def detect_category(tokens: list[str]) -> str:
    best, best_hits = "General", 0
    for category, keywords in CATEGORY_KEYWORDS.items():
        hits = sum(1 for t in tokens if t in keywords)
        if hits > best_hits:
            best, best_hits = category, hits
    return best
