import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DEMO_SNIPPETS, LABELS, ORIGINAL_PROJECT,
  demoCategories, demoKeywords, demoOverview, type Snippet,
} from './lib/demoData'
import { predictSentiment, type Label, type Prediction } from './lib/sentiment'

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '')
type ApiState = 'demo' | 'checking' | 'live' | 'offline'

const EXAMPLES = [
  'The lectures are clear, the labs are modern and the staff are really helpful.',
  'Wi-Fi is slow, the classroom is crowded and support was unhelpful.',
  'The timetable was published on Monday morning.',
  'The food is not good, but the hostel staff are friendly.',
]

/* Reveal-on-scroll wrapper (disabled by prefers-reduced-motion in CSS). */
function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReduced(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

/* Pointer tilt + shine (fine pointers only; transform/opacity only). */
function handleTilt(e: React.PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse') return
  const el = e.currentTarget
  const rect = el.getBoundingClientRect()
  const x = (e.clientX - rect.left) / rect.width
  const y = (e.clientY - rect.top) / rect.height
  el.style.setProperty('--ry', `${(x - 0.5) * 10}deg`)
  el.style.setProperty('--rx', `${(0.5 - y) * 10}deg`)
  el.style.setProperty('--mx', `${x * 100}%`)
  el.style.setProperty('--my', `${y * 100}%`)
}
function resetTilt(e: React.PointerEvent<HTMLElement>) {
  const el = e.currentTarget
  el.style.setProperty('--rx', '0deg')
  el.style.setProperty('--ry', '0deg')
}

function Reveal({ children, className = '', delay = 0 }: {
  children: React.ReactNode; className?: string; delay?: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); io.disconnect() } },
      { threshold: 0.12 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div ref={ref} className={`reveal ${visible ? 'is-visible' : ''} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  )
}

function Donut({ percent }: { percent: Record<Label, number> }) {
  const r = 70
  const circumference = 2 * Math.PI * r
  let offset = 0
  const segments = LABELS.map((label) => {
    const fraction = percent[label] / 100
    const seg = { label, dash: fraction * circumference, offset: -offset * circumference }
    offset += fraction
    return seg
  })
  return (
    <figure className="donut-wrap">
      <svg viewBox="0 0 180 180" role="img" className="donut"
        aria-label={`Demo sentiment split: positive ${percent.positive} percent, neutral ${percent.neutral} percent, negative ${percent.negative} percent`}>
        <circle cx="90" cy="90" r={r} className="donut-track" />
        {segments.map((s) => (
          <circle key={s.label} cx="90" cy="90" r={r}
            className={`donut-seg seg-${s.label}`}
            strokeDasharray={`${Math.max(s.dash - 3, 0)} ${circumference}`}
            strokeDashoffset={s.offset} />
        ))}
        <text x="90" y="86" textAnchor="middle" className="donut-centre">{percent.positive}%</text>
        <text x="90" y="106" textAnchor="middle" className="donut-sub">positive (demo)</text>
      </svg>
      <figcaption>
        <ul className="legend">
          {LABELS.map((label) => (
            <li key={label}><span className={`dot dot-${label}`} aria-hidden="true" />
              {label} · {percent[label]}%</li>
          ))}
        </ul>
      </figcaption>
    </figure>
  )
}

export default function App() {
  const overview = useMemo(demoOverview, [])
  const categories = useMemo(demoCategories, [])
  const keywords = useMemo(() => demoKeywords(), [])
  const [apiState, setApiState] = useState<ApiState>(API_URL ? 'checking' : 'demo')
  const [filter, setFilter] = useState<'all' | Label>('all')
  const [openCategory, setOpenCategory] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [result, setResult] = useState<Prediction | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  const lastTriggerRef = useRef<HTMLElement | null>(null)
  const heroRef = useRef<HTMLElement>(null)
  const reducedMotion = usePrefersReducedMotion()
  const [scrollProgress, setScrollProgress] = useState(0)
  const [showBackToTop, setShowBackToTop] = useState(false)

  // Scroll-linked progress bar + back-to-top visibility (rAF-throttled).
  useEffect(() => {
    let ticking = false
    const onScroll = () => {
      if (ticking) return
      ticking = true
      window.requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - window.innerHeight
        setScrollProgress(max > 0 ? Math.min(window.scrollY / max, 1) : 0)
        setShowBackToTop(window.scrollY > 700)
        ticking = false
      })
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Gentle pointer parallax on the hero cards (never moves layout).
  function handleHeroParallax(e: React.PointerEvent<HTMLElement>) {
    if (reducedMotion || e.pointerType !== 'mouse' || !heroRef.current) return
    const rect = heroRef.current.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width - 0.5
    const y = (e.clientY - rect.top) / rect.height - 0.5
    heroRef.current.style.setProperty('--parallax-x', `${x * 14}px`)
    heroRef.current.style.setProperty('--parallax-y', `${y * 10}px`)
  }

  // Honest API status: demo data is shown immediately; the API only upgrades
  // the status pill, it never blocks or zeroes the page.
  useEffect(() => {
    if (!API_URL) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 4000)
    fetch(`${API_URL}/api/health`, { signal: controller.signal })
      .then((r) => setApiState(r.ok ? 'live' : 'offline'))
      .catch(() => setApiState('offline'))
      .finally(() => window.clearTimeout(timer))
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [])

  const visibleSnippets = DEMO_SNIPPETS.filter((s) => filter === 'all' || s.label === filter)
  const activeCategory = categories.find((c) => c.category === openCategory)

  // Modal: focus in on open, trap Tab, Escape closes, focus returns to trigger.
  useEffect(() => {
    if (!openCategory) return
    const dialog = dialogRef.current
    dialog?.querySelector<HTMLElement>('button')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenCategory(null)
      if (e.key !== 'Tab' || !dialog) return
      const focusables = [...dialog.querySelectorAll<HTMLElement>('button, [href], input, textarea')]
      if (!focusables.length) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      lastTriggerRef.current?.focus()
    }
  }, [openCategory])

  async function runPrediction(input: string) {
    const trimmed = input.trim()
    if (!trimmed) { setError('Please type a comment first.'); setResult(null); return }
    if (trimmed.length > 1000) { setError('Please keep it under 1,000 characters.'); setResult(null); return }
    setError('')
    setBusy(true)
    try {
      if (API_URL && apiState === 'live') {
        const r = await fetch(`${API_URL}/api/predict`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: trimmed }),
        })
        if (!r.ok) throw new Error('api')
        const data = await r.json()
        setResult({
          label: data.label, confidence: data.confidence, probabilities: data.probabilities,
          score: data.score, category: data.category, method: data.method,
          disclaimer: data.disclaimer,
          matchedWords: (data.matched_words ?? []).map((m: Record<string, unknown>) => ({
            word: m.word, polarity: m.polarity, contribution: m.contribution, negated: m.negated,
          })),
        })
      } else {
        // Small pause so the result transition is perceptible, not a fake loader.
        await new Promise((resolve) => window.setTimeout(resolve, 180))
        setResult(predictSentiment(trimmed))
      }
    } catch {
      setApiState('offline')
      setResult(predictSentiment(trimmed))
    } finally {
      setBusy(false)
    }
  }

  const apiLabel = {
    demo: 'Demo data · backend not connected',
    checking: 'Demo data · checking backend…',
    live: 'Live API connected',
    offline: 'Demo data · backend unreachable',
  }[apiState]

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <div className="scroll-progress" aria-hidden="true"
        style={{ transform: `scaleX(${scrollProgress})` }} />
      <header className="site-header">
        <a className="brand" href="#top" aria-label="AK Project Muse home">
          <span className="brand-mark" aria-hidden="true">AK</span>
          <span>AK Project <strong>Muse</strong></span>
        </a>
        <nav aria-label="Sections">
          <a href="#story">Story</a>
          <a href="#sentiment">Sentiment</a>
          <a href="#categories">Categories</a>
          <a href="#playground">Playground</a>
          <a href="#model">Model</a>
        </nav>
        <span className={`api-pill api-${apiState}`} role="status">{apiLabel}</span>
      </header>

      <main id="main">
        {/* ---------- Hero ---------- */}
        <section className="hero" id="top" aria-labelledby="hero-heading"
          ref={heroRef} onPointerMove={handleHeroParallax}>
          <div className="aurora" aria-hidden="true">
            <span className="aurora-blob blob-teal" />
            <span className="aurora-blob blob-amber" />
            <span className="aurora-blob blob-red" />
          </div>
          <div className="hero-copy">
            <p className="eyebrow">Campus feedback · motion experience · Muse edition</p>
            <h1 id="hero-heading">
              <span className="line-mask"><span className="line-inner">Student voices,</span></span>
              <span className="line-mask"><span className="line-inner line-delay"><em>made visible.</em></span></span>
            </h1>
            <p className="lede">
              An animated tour of campus feedback sentiment — what students praise,
              what frustrates them, and the words that give it away. Try the
              prediction playground and see the scoring explain itself.
            </p>
            <div className="hero-actions">
              <a className="btn btn-primary" href="#playground">Try the playground</a>
              <a className="btn btn-ghost" href="#story">How it works</a>
            </div>
            <p className="honesty-note">
              This edition runs on a clearly labelled built-in demo dataset, so it
              works instantly with no backend. Original project figures are
              attributed separately below.
            </p>
          </div>
          <div className="hero-cards" aria-label="Example demo review cards">
            {DEMO_SNIPPETS.slice(0, 4).map((s, i) => (
              <article key={s.text} className={`float-card card-${s.label}`}
                style={{
                  animationDelay: `${i * 0.7}s`,
                  ['--depth' as string]: `${(i % 2 === 0 ? 1 : -0.7) * (0.5 + i * 0.22)}`,
                }}>
                <span className={`chip chip-${s.label}`}>{s.label}</span>
                <p>“{s.text}”</p>
                <small>{s.category} · demo example</small>
              </article>
            ))}
          </div>
        </section>

        <div className="marquee" aria-hidden="true">
          <div className="marquee-track">
            {[0, 1].map((copy) => (
              <span key={copy}>
                {keywords.slice(0, 10).map((k) => <span key={k.word} className="marquee-word">{k.word} · </span>)}
              </span>
            ))}
          </div>
        </div>

        {/* ---------- Story ---------- */}
        <section className="section" id="story" aria-labelledby="story-heading">
          <Reveal>
            <p className="eyebrow">How it works</p>
            <h2 id="story-heading">From raw comments to a story in three steps</h2>
          </Reveal>
          <ol className="steps">
            {[
              ['Collect', 'Student comments arrive as short, messy, honest text — praise, complaints and everything between.'],
              ['Classify', 'Each comment is scored for sentiment and grouped by topic: teaching, facilities, food, support, campus life.'],
              ['Explain', 'Every prediction shows the exact words that drove it, so the result can be questioned, not just trusted.'],
            ].map(([title, body], i) => (
              <Reveal key={title} delay={i * 120}>
                <li className="step-card">
                  <span className="step-number" aria-hidden="true">{i + 1}</span>
                  <h3>{title}</h3><p>{body}</p>
                </li>
              </Reveal>
            ))}
          </ol>
        </section>

        {/* ---------- Sentiment ---------- */}
        <section className="section section-alt" id="sentiment" aria-labelledby="sentiment-heading">
          <Reveal>
            <p className="eyebrow">Sentiment overview · demo dataset</p>
            <h2 id="sentiment-heading">The mood, at a glance</h2>
            <p className="section-lede">
              {overview.total} invented demo comments, labelled by hand for this
              edition. Positive, neutral and negative are all shown — neutral is
              never hidden inside the other two.
            </p>
          </Reveal>
          <div className="sentiment-grid">
            <Reveal><Donut percent={overview.percent} /></Reveal>
            <Reveal delay={120}>
              <div className="bars">
                {LABELS.map((label) => (
                  <div key={label} className="bar-row">
                    <span className="bar-label">{label}</span>
                    <div className="bar-track" role="img"
                      aria-label={`${label}: ${overview.counts[label]} of ${overview.total} demo comments, ${overview.percent[label]} percent`}>
                      <div className={`bar-fill fill-${label}`} style={{ ['--bar-width' as string]: `${overview.percent[label]}%` }} />
                    </div>
                    <span className="bar-value">{overview.counts[label]} · {overview.percent[label]}%</span>
                  </div>
                ))}
                <p className="fine-print">
                  Demo numbers only. The original project analysed{' '}
                  {ORIGINAL_PROJECT.reviews.toLocaleString()} reviews (
                  {ORIGINAL_PROJECT.percent.positive}% positive,{' '}
                  {ORIGINAL_PROJECT.percent.neutral}% neutral,{' '}
                  {ORIGINAL_PROJECT.percent.negative}% negative) — see Model.
                </p>
              </div>
            </Reveal>
          </div>

          <div className="filter-tabs" role="tablist" aria-label="Filter demo review cards by sentiment">
            {(['all', ...LABELS] as const).map((value) => (
              <button key={value} role="tab" aria-selected={filter === value}
                className={filter === value ? 'tab is-active' : 'tab'}
                onClick={() => setFilter(value)}>
                {value === 'all' ? 'All' : value}
              </button>
            ))}
          </div>
          <div className="card-grid" aria-live="polite">
            {visibleSnippets.map((s: Snippet) => (
              <article key={s.text} className={`review-card card-${s.label}`}>
                <span className={`chip chip-${s.label}`}>{s.label}</span>
                <p>“{s.text}”</p>
                <small>{s.category} · demo example</small>
              </article>
            ))}
          </div>
        </section>

        {/* ---------- Categories ---------- */}
        <section className="section" id="categories" aria-labelledby="categories-heading">
          <Reveal>
            <p className="eyebrow">Categories · demo dataset</p>
            <h2 id="categories-heading">Where the feedback lands</h2>
            <p className="section-lede">Select a category to see its demo comments and sentiment mix.</p>
          </Reveal>
          <div className="category-grid">
            {categories.map((c, i) => (
              <Reveal key={c.category} delay={i * 90}>
                <button type="button" className="category-card tilt-card"
                  aria-haspopup="dialog"
                  onPointerMove={reducedMotion ? undefined : handleTilt}
                  onPointerLeave={resetTilt}
                  onClick={(e) => { lastTriggerRef.current = e.currentTarget; setOpenCategory(c.category) }}>
                  <span className="category-name">{c.category}</span>
                  <span className="category-total">{c.total} demo comments</span>
                  <span className="mini-bars" aria-hidden="true">
                    {LABELS.map((label) => (
                      <span key={label} className={`mini-bar fill-${label}`}
                        style={{ ['--bar-width' as string]: `${c.total ? (100 * c.counts[label]) / c.total : 0}%` }} />
                    ))}
                  </span>
                  <span className="category-mix">
                    {c.counts.positive} positive · {c.counts.neutral} neutral · {c.counts.negative} negative
                  </span>
                  <span className="category-cta">View examples →</span>
                </button>
              </Reveal>
            ))}
          </div>

          <Reveal>
            <h3 className="words-heading">Words that keep coming up <small>(demo dataset)</small></h3>
            <ul className="word-cloud">
              {keywords.map((k, i) => (
                <li key={k.word} className="word-lit"
                  style={{
                    fontSize: `${0.95 + k.count * 0.22}rem`,
                    transitionDelay: `${i * 70}ms`,
                  }}>
                  {k.word} <small>×{k.count}</small>
                </li>
              ))}
            </ul>
          </Reveal>
        </section>

        {/* ---------- Playground ---------- */}
        <section className="section section-alt" id="playground" aria-labelledby="playground-heading">
          <Reveal>
            <p className="eyebrow">Prediction playground</p>
            <h2 id="playground-heading">Type a comment. Watch it get scored.</h2>
            <p className="section-lede">
              Runs instantly in your browser{API_URL ? ', or via the API when connected' : ''}.
              The scorer is a transparent word list — every matched word is shown.
            </p>
          </Reveal>
          <Reveal>
            <div className="playground">
              <label htmlFor="comment-input">Your student comment</label>
              <textarea id="comment-input" rows={4} maxLength={1000} value={text}
                placeholder="e.g. The lectures are clear and the library is a great place to study."
                onChange={(e) => setText(e.target.value)} />
              <div className="example-chips" aria-label="Example comments">
                {EXAMPLES.map((example) => (
                  <button key={example} type="button" className="example-chip"
                    onClick={() => { setText(example); void runPrediction(example) }}>
                    {example}
                  </button>
                ))}
              </div>
              <button type="button" className="btn btn-primary" disabled={busy}
                onClick={() => void runPrediction(text)}>
                {busy ? 'Scoring…' : 'Predict sentiment'}
              </button>
              <div aria-live="polite" aria-atomic="true">
                {error && <p className="playground-error" role="alert">{error}</p>}
                {result && !error && (
                  <div className={`result result-${result.label}`} key={`${result.label}-${result.score}-${text}`}>
                    {result.label === 'positive' && !reducedMotion && (
                      <span className="confetti" aria-hidden="true">
                        {Array.from({ length: 18 }, (_, i) => (
                          <span key={i} className={`confetti-piece piece-${i % 3}`}
                            style={{
                              left: `${(i * 53) % 100}%`,
                              animationDelay: `${(i % 6) * 90}ms`,
                              ['--drift' as string]: `${((i * 37) % 61) - 30}px`,
                            }} />
                        ))}
                      </span>
                    )}
                    <p className="result-headline">
                      <span className={`chip chip-${result.label}`}>{result.label}</span>
                      <strong>{Math.round(result.confidence * 100)}% confidence</strong>
                      <span>· topic: {result.category}</span>
                    </p>
                    <div className="bars">
                      {LABELS.map((label) => (
                        <div key={label} className="bar-row">
                          <span className="bar-label">{label}</span>
                          <div className="bar-track">
                            <div className={`bar-fill fill-${label}`}
                              style={{ ['--bar-width' as string]: `${Math.round(result.probabilities[label] * 100)}%` }} />
                          </div>
                          <span className="bar-value">{Math.round(result.probabilities[label] * 100)}%</span>
                        </div>
                      ))}
                    </div>
                    {result.matchedWords.length > 0 ? (
                      <p className="matched">
                        Words that drove this:{' '}
                        {result.matchedWords.map((m, i) => (
                          <span key={i} className={`matched-word matched-${m.polarity}`}>
                            {m.negated ? 'not ' : ''}{m.word} ({m.contribution > 0 ? '+' : ''}{m.contribution})
                          </span>
                        ))}
                      </p>
                    ) : (
                      <p className="matched">No sentiment words matched, so this reads as neutral.</p>
                    )}
                    <p className="fine-print">{result.method}. {result.disclaimer}</p>
                  </div>
                )}
              </div>
            </div>
          </Reveal>
        </section>

        {/* ---------- Model ---------- */}
        <section className="section section-dark" id="model" aria-labelledby="model-heading">
          <Reveal>
            <p className="eyebrow eyebrow-light">Model &amp; honesty</p>
            <h2 id="model-heading">Two different things, labelled clearly</h2>
          </Reveal>
          <div className="model-grid">
            <Reveal>
              <article className="model-card">
                <h3>This Muse edition</h3>
                <ul>
                  <li>Transparent lexicon scorer with negation (“not good”) and intensifier (“very good”) handling.</li>
                  <li>Built-in invented demo dataset — works with no backend, no cold start, no false zeros.</li>
                  <li>Optional FastAPI backend mirrors the same endpoints and scoring.</li>
                  <li>Limitations: sarcasm and mixed reviews can be misread; neutral is hardest for a word list.</li>
                </ul>
              </article>
            </Reveal>
            <Reveal delay={120}>
              <article className="model-card">
                <h3>Original project (Aravind, built with Claude)</h3>
                <ul>
                  <li>{ORIGINAL_PROJECT.reviews.toLocaleString()} reviews · {ORIGINAL_PROJECT.opinions.toLocaleString()} annotated opinions.</li>
                  <li>Review-level sentiment: {ORIGINAL_PROJECT.percent.positive}% positive, {ORIGINAL_PROJECT.percent.neutral}% neutral, {ORIGINAL_PROJECT.percent.negative}% negative.</li>
                  <li>Trained model: {ORIGINAL_PROJECT.accuracyPercent}% accuracy, {ORIGINAL_PROJECT.macroF1} macro F1.</li>
                  <li>Those metrics belong to the original trained model — not to this demo.</li>
                </ul>
              </article>
            </Reveal>
          </div>
          <Reveal>
            <div className="table-wrap">
              <table>
                <caption>How the demo lexicon weighs example words</caption>
                <thead><tr><th scope="col">Word</th><th scope="col">Direction</th><th scope="col">Weight</th><th scope="col">With “not”</th></tr></thead>
                <tbody>
                  <tr><td>excellent</td><td>positive</td><td>+2.6</td><td>flips negative</td></tr>
                  <tr><td>helpful</td><td>positive</td><td>+1.9</td><td>flips negative</td></tr>
                  <tr><td>slow</td><td>negative</td><td>−1.4</td><td>flips positive</td></tr>
                  <tr><td>terrible</td><td>negative</td><td>−2.6</td><td>flips positive</td></tr>
                </tbody>
              </table>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="site-footer">
        <p><strong>AK Project Muse</strong> — an improved edition of Aravind’s Campus Feedback Motion Experience. The original repository is untouched.</p>
        <p>
          Dataset attribution (original project): {ORIGINAL_PROJECT.dataset}, licensed{' '}
          {ORIGINAL_PROJECT.licence}. Demo comments on this page are invented examples.
        </p>
        <p>Built by Aravind · Muse edition</p>
      </footer>

      <button type="button"
        className={`back-to-top ${showBackToTop ? 'is-shown' : ''}`}
        aria-label="Back to top" aria-hidden={!showBackToTop}
        tabIndex={showBackToTop ? 0 : -1}
        onClick={() => window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' })}>
        ↑
      </button>

      {activeCategory && (
        <div className="dialog-backdrop" onClick={() => setOpenCategory(null)}>
          <div ref={dialogRef} className="dialog" role="dialog" aria-modal="true"
            aria-labelledby="dialog-title" onClick={(e) => e.stopPropagation()}>
            <div className="dialog-head">
              <h3 id="dialog-title">{activeCategory.category}</h3>
              <button type="button" className="dialog-close" aria-label="Close category details"
                onClick={() => setOpenCategory(null)}>✕</button>
            </div>
            <p>
              {activeCategory.counts.positive} positive · {activeCategory.counts.neutral} neutral ·{' '}
              {activeCategory.counts.negative} negative (demo dataset)
            </p>
            <ul className="dialog-list">
              {activeCategory.examples.map((s) => (
                <li key={s.text}>
                  <span className={`chip chip-${s.label}`}>{s.label}</span> “{s.text}”
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  )
}
