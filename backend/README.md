# AK Project Muse — backend

FastAPI demo API mirroring the original project's endpoint shape, serving a
clearly labelled built-in demo dataset and a transparent lexicon predictor.
No trained-model file is loaded.

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate   ·   macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000   # docs at http://localhost:8000/docs
```

Tests: `pip install -r requirements-dev.txt && python -m pytest -q`

Production: set `CORS_ORIGINS=https://your-frontend.example` and run
`uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
