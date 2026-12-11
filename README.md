# AK Project Muse 🎓

**Campus feedback sentiment, made visible** — an improved, professional
edition of Aravind's *Campus Feedback Motion Experience* (originally built
with Claude). The original repository is untouched; this is a clean new
codebase in a new repository.

> **Honesty note:** this edition runs on a small, clearly labelled
> **built-in demo dataset** (invented example comments) and a **transparent
> lexicon scorer**, so the live demo works instantly with no backend.
> Figures from the original project (6,390 reviews, 26,885 opinions,
> 62.3% / 7.8% / 29.9% positive/neutral/negative, trained model at 76.2%
> accuracy and 0.643 macro F1) are attributed to the original project and
> its EduRABSA dataset (CC BY-NC-SA 4.0) wherever they appear — they are
> **not** results of this demo.

## ✨ Features

- **Motion-rich v2 animation system** (Framer Motion + GSAP ScrollTrigger +
  Lenis smooth scrolling):
  - Intro loader curtain counting 0→100% that lifts with a curved wipe
  - **Pinned scroll story** — review cards start scattered, scroll scrubs
    them into three sentiment piles, then out into a ring with filter pills
    that light up one mood at a time
  - **3D coverflow carousel** — drag / swipe / tap / arrow keys, auto-advance
    with pause on hover or focus, spring physics on every card
  - Hero masked-line headline reveal, floating cards with multi-depth
    pointer parallax, animated aurora + grain backdrop, magnetic buttons,
    animated counters and a scroll cue
  - Scroll-scrubbed keyword lighting with a sticky heading, donut stroke
    draw-in, growing bars, giant outlined background words, twin marquees
    running in opposite directions
  - **Tap physics everywhere** — ripple ink, spring press states, sliding
    tab pills, 3D tilt-and-shine category cards, shared-element spring
    modal, animated probability bars with counted confidence, confetti
    burst on positive predictions, shake on negative, staggered example
    chips and matched-word pops
  - Custom cursor ring that expands and labels itself ("drag", "tap",
    "open"…) on desktop, hide-on-scroll-down header with active-section
    underline, gradient scroll progress bar, back-to-top progress ring
  - All transform/opacity based; `prefers-reduced-motion` disables pinning,
    parallax, cursor, marquee, confetti and smooth scrolling while keeping
    every value correct and visible. CSS 3D is used instead of WebGL
    (Three.js) for the carousel — lighter bundle, crisp text, no fallback
    scene needed
- **Sentiment overview** — labelled donut + bars (positive, **neutral**, negative)
- **Filterable review cards** with proper tab semantics
- **Category explorer** — real buttons opening a focus-trapped dialog
  (Escape to close, focus returns to the card)
- **Keyword cloud + marquee** from the demo dataset
- **Prediction playground** — works fully in the browser, explains itself
  word by word, handles negation ("not good") and intensifiers ("very good"),
  announces results via `aria-live`
- **Honest API status pill** — demo data is shown immediately; a connected
  backend only upgrades the status, never blocks the page or shows false zeros
- **Accessible by default** — persistent header (incl. Playground link),
  skip link, visible focus, legible small-text contrast,
  `prefers-reduced-motion` respected, mobile stacking throughout

## 🧱 Tech stack

| Layer | Tech |
|---|---|
| Frontend | React 18 + Vite + TypeScript + Framer Motion + GSAP ScrollTrigger + Lenis smooth scroll, hand-written CSS (CSS 3D coverflow instead of WebGL) |
| Backend | FastAPI (Python) mirroring the original API shape |
| Scoring | Transparent lexicon with negation + intensifier handling (same logic in TS and Python) |
| Tests | pytest + FastAPI TestClient |

## ▶️ Run locally

**Frontend only (standalone demo — no backend needed):**

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

**Backend (optional):**

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate   ·   macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Then point the frontend at it: copy `frontend/.env.example` to
`frontend/.env` and set `VITE_API_URL=http://localhost:8000`, and restart
`npm run dev`. The header pill will switch to “Live API connected”.

**Checks:**

```bash
cd frontend && npm run build          # typecheck + production build
cd backend  && pip install -r requirements-dev.txt && python -m pytest -q
```

## 🔌 API

| Endpoint | Description |
|---|---|
| `GET /api/health` | Service status |
| `GET /api/snippets?per_label=6` | Demo review cards per sentiment label |
| `GET /api/overview` | Demo counts + percentages (all three labels) |
| `GET /api/categories` | Per-category sentiment mix |
| `GET /api/keywords` | Most frequent demo words |
| `POST /api/predict` | `{ "text": "..." }` → label, probabilities, matched words, topic |
| `GET /api/model` | This edition's method + original project figures, kept separate |

Interactive docs at `http://localhost:8000/docs` when the backend runs.

## 🚀 Deployment

**Frontend → Vercel (recommended live demo):** import this repository in
Vercel and deploy from the **repository root** — the included `vercel.json`
already sets the install/build commands and output directory
(`frontend/dist`). No environment variables are required for the standalone
demo. To use a deployed backend, set `VITE_API_URL` in Vercel project
settings and redeploy.

**Backend → any Python host** (Render, Railway, Fly.io, a VPS…):
start command `uvicorn app.main:app --host 0.0.0.0 --port $PORT` from the
`backend/` directory, after `pip install -r requirements.txt`. Set
`CORS_ORIGINS` to your frontend origin in production (defaults to `*` for
demo convenience).

## 📁 Structure

```text
frontend/   React + Vite + TypeScript app (src/App.tsx, src/motion/, src/sections/, src/lib/, src/styles.css)
backend/    FastAPI app (app/main.py, app/sentiment.py, app/data.py, tests/)
vercel.json Root deployment config for the frontend
```

## 🙏 Credits

- Original project & idea: **Aravind** ([@akaravindpc2026-arc](https://github.com/akaravindpc2026-arc)),
  built with Claude — [campus-feedback-motion-experience](https://github.com/akaravindpc2026-arc/campus-feedback-motion-experience)
- This Muse edition: clean rebuild with professional polish, accessibility
  fixes, and an honest standalone demo mode
- Original dataset: **EduRABSA**, CC BY-NC-SA 4.0
