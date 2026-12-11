"""Built-in demo dataset.

These are short, invented example comments written for this demo edition so
the site works with no external files. They are NOT student reviews and must
never be presented as dataset findings. Original-project figures live in
ORIGINAL_PROJECT below, clearly attributed and kept separate.
"""
from collections import Counter

SNIPPETS = [
    {"text": "The lectures are clear and the professor is really helpful.", "label": "positive", "category": "Teaching"},
    {"text": "Library is spacious, clean and a great place to study.", "label": "positive", "category": "Facilities"},
    {"text": "Canteen food is good and the staff are friendly.", "label": "positive", "category": "Food & Housing"},
    {"text": "The support office solved my problem quickly.", "label": "positive", "category": "Support"},
    {"text": "Campus clubs make it easy to meet friends.", "label": "positive", "category": "Campus Life"},
    {"text": "Modern labs and useful practical sessions.", "label": "positive", "category": "Facilities"},
    {"text": "I loved the workshop, it was excellent.", "label": "positive", "category": "Teaching"},
    {"text": "The hostel room is comfortable and welcoming.", "label": "positive", "category": "Food & Housing"},
    {"text": "Classes are okay, nothing special either way.", "label": "neutral", "category": "Teaching"},
    {"text": "The library timings are average for exam week.", "label": "neutral", "category": "Facilities"},
    {"text": "Food is fine, the menu changes every week.", "label": "neutral", "category": "Food & Housing"},
    {"text": "Admin replies take a day or two, as expected.", "label": "neutral", "category": "Support"},
    {"text": "Wi-Fi is slow and the classroom gets crowded.", "label": "negative", "category": "Facilities"},
    {"text": "The lecture was confusing and quite boring.", "label": "negative", "category": "Teaching"},
    {"text": "Hostel food was disappointing and expensive.", "label": "negative", "category": "Food & Housing"},
    {"text": "Support was unhelpful and my issue was delayed.", "label": "negative", "category": "Support"},
    {"text": "The event was noisy and badly organised.", "label": "negative", "category": "Campus Life"},
    {"text": "Broken chairs and dirty washrooms near the lab.", "label": "negative", "category": "Facilities"},
]

# Figures from Aravind's ORIGINAL project/dataset, for attribution only.
# They do not describe this demo dataset or the lexicon predictor.
ORIGINAL_PROJECT = {
    "name": "Campus Feedback Motion Experience (original)",
    "reviews": 6390,
    "opinions": 26885,
    "review_level_sentiment_percent": {"positive": 62.3, "neutral": 7.8, "negative": 29.9},
    "trained_model": {"accuracy_percent": 76.2, "macro_f1": 0.643},
    "dataset": "EduRABSA",
    "dataset_licence": "CC BY-NC-SA 4.0",
    "note": "Original project figures, shown for context. This Muse edition "
            "uses a small invented demo dataset and a lexicon predictor.",
}


def overview() -> dict:
    counts = Counter(s["label"] for s in SNIPPETS)
    total = len(SNIPPETS)
    return {
        "source": "built-in demo dataset (invented examples)",
        "total_snippets": total,
        "counts": {label: counts.get(label, 0) for label in ("positive", "neutral", "negative")},
        "percent": {label: round(100 * counts.get(label, 0) / total, 1)
                    for label in ("positive", "neutral", "negative")},
    }


def categories() -> list[dict]:
    result = []
    for category in sorted({s["category"] for s in SNIPPETS}):
        items = [s for s in SNIPPETS if s["category"] == category]
        counts = Counter(s["label"] for s in items)
        result.append({
            "category": category,
            "total": len(items),
            "counts": {label: counts.get(label, 0) for label in ("positive", "neutral", "negative")},
            "example": items[0]["text"],
        })
    return result


def keywords(limit: int = 16) -> list[dict]:
    from .sentiment import tokenize

    stop = {"the", "is", "and", "a", "to", "of", "it", "my", "for", "was", "are", "or", "in", "on"}
    words: Counter[str] = Counter()
    for snippet in SNIPPETS:
        words.update(t for t in tokenize(snippet["text"]) if t not in stop and len(t) > 2)
    return [{"word": w, "count": c} for w, c in words.most_common(limit)]
