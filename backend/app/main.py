"""AK Project Muse API — FastAPI demo backend.

Mirrors the original project's endpoint shape, but serves a clearly
labelled built-in demo dataset and a transparent lexicon predictor.
No trained-model file is loaded.
"""
import os

from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

from . import data
from .sentiment import predict

MAX_TEXT_CHARS = 1000

app = FastAPI(
    title="AK Project Muse API",
    version="1.0.0",
    description="Campus feedback sentiment demo. Demo data + lexicon predictor; "
                "original trained-model figures are attributed separately.",
)

origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


class PredictRequest(BaseModel):
    text: str = Field(..., description="A student comment to classify")

    @field_validator("text")
    @classmethod
    def _validate(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Text must not be empty.")
        if len(v) > MAX_TEXT_CHARS:
            raise ValueError(f"Text must be at most {MAX_TEXT_CHARS} characters.")
        return v


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "service": "ak-project-muse-api", "data": "built-in demo dataset"}


@app.get("/api/snippets")
def snippets(per_label: int = Query(6, ge=1, le=50)) -> dict:
    items: list[dict] = []
    for label in ("positive", "neutral", "negative"):
        items.extend([s for s in data.SNIPPETS if s["label"] == label][:per_label])
    return {"source": "built-in demo dataset (invented examples)", "items": items}


@app.get("/api/overview")
def overview() -> dict:
    return data.overview()


@app.get("/api/categories")
def categories() -> dict:
    return {"source": "built-in demo dataset (invented examples)", "items": data.categories()}


@app.get("/api/keywords")
def keywords(limit: int = Query(16, ge=1, le=50)) -> dict:
    return {"source": "built-in demo dataset (invented examples)", "items": data.keywords(limit)}


@app.post("/api/predict")
def predict_endpoint(request: PredictRequest) -> dict:
    return predict(request.text)


@app.get("/api/model")
def model() -> dict:
    return {
        "this_edition": {
            "method": "transparent lexicon with negation + intensifier handling",
            "trained_model_loaded": False,
            "limitations": [
                "Sarcasm and mixed reviews can be misread.",
                "Neutral is the hardest class for a word-list approach.",
                "Demo dataset is invented examples, not student reviews.",
            ],
        },
        "original_project": data.ORIGINAL_PROJECT,
    }
