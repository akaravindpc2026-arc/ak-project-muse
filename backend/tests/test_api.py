from fastapi.testclient import TestClient

from app.main import app
from app.sentiment import predict

client = TestClient(app)


def test_health():
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_overview_is_demo_labelled_and_consistent():
    body = client.get("/api/overview").json()
    assert "demo" in body["source"]
    assert sum(body["counts"].values()) == body["total_snippets"]
    assert abs(sum(body["percent"].values()) - 100.0) < 0.5
    assert set(body["counts"]) == {"positive", "neutral", "negative"}


def test_snippets_categories_keywords():
    snippets = client.get("/api/snippets?per_label=2").json()["items"]
    assert {s["label"] for s in snippets} == {"positive", "neutral", "negative"}
    categories = client.get("/api/categories").json()["items"]
    assert categories and all("counts" in c for c in categories)
    keywords = client.get("/api/keywords").json()["items"]
    assert keywords and all(k["count"] >= 1 for k in keywords)


def test_predict_positive_negative_neutral():
    assert predict("The lectures are excellent and the staff are helpful")["label"] == "positive"
    assert predict("Wi-Fi is slow, rooms are dirty and support is unhelpful")["label"] == "negative"
    assert predict("The timetable was published on Monday")["label"] == "neutral"


def test_predict_negation_and_probabilities():
    result = predict("The food is not good")
    assert result["label"] == "negative"
    assert abs(sum(result["probabilities"].values()) - 1.0) < 0.01
    assert result["matched_words"]


def test_predict_validation():
    assert client.post("/api/predict", json={"text": "   "}).status_code == 422
    assert client.post("/api/predict", json={"text": "x" * 1001}).status_code == 422


def test_model_separates_demo_from_original():
    body = client.get("/api/model").json()
    assert body["this_edition"]["trained_model_loaded"] is False
    assert body["original_project"]["dataset"] == "EduRABSA"
    assert body["original_project"]["trained_model"]["accuracy_percent"] == 76.2
