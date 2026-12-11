import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AnimatePresence, motion, useMotionValue, useScroll, useSpring, useTransform,
} from 'framer-motion'
import {
  DEMO_SNIPPETS, LABELS, ORIGINAL_PROJECT,
  demoCategories, demoKeywords, demoOverview,
} from './lib/demoData'
import { predictSentiment, type Label, type Prediction } from './lib/sentiment'
import {
  Counter, Cursor, Loader, Magnetic, Reveal, gsap,
  handleTilt, resetTilt, usePrefersReducedMotion, useRipples, useSmoothScroll,
} from './motion/motion'
import Story from './sections/Story'
import Carousel from './sections/Carousel'

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '')
type ApiState = 'demo' | 'checking' | 'live' | 'offline'

const EXAMPLES = [
  'The lectures are clear, the labs are modern and the staff are really helpful.',
  'Wi-Fi is slow, the classroom is crowded and support was unhelpful.',
  'The timetable was published on Monday morning.',
  'The food is not good, but the hostel staff are friendly.',
]

const NAV = [
  ['story', 'Story'], ['dataset', 'Dataset'], ['sentiment', 'Sentiment'],
  ['categories', 'Categories'], ['playground', 'Playground'], ['model', 'Model'],
] as const

/* Donut with stroke draw-in; final values always in aria-label/legend. */
function Donut({ percent, reducedMotion }: {
  percent: Record<Label, number>; reducedMotion: boolean
}) {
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
        {segments.map((s, i) => (
          <motion.circle key={s.label} cx="90" cy="90" r={r}
            className={`donut-seg seg-${s.label}`}
            strokeDashoffset={s.offset}
            initial={reducedMotion
              ? { strokeDasharray: `${Math.max(s.dash - 3, 0)} ${circumference}` }
              : { strokeDasharray: `0 ${circumference}` }}
            whileInView={{ strokeDasharray: `${Math.max(s.dash - 3, 0)} ${circumference}` }}
            viewport={{ once: true, amount: 0.6 }}
            transition={{ duration: 1.3, delay: i * 0.22, ease: [0.22, 1, 0.36, 1] }}
          />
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
  const [openCategory, setOpenCategory] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [result, setResult] = useState<Prediction | null>(null)
  const [resultKey, setResultKey] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [headerHidden, setHeaderHidden] = useState(false)
  const [activeSection, setActiveSection] = useState<string>('story')
  const [showBackToTop, setShowBackToTop] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  const lastTriggerRef = useRef<HTMLElement | null>(null)
  const heroRef = useRef<HTMLElement>(null)
  const wordsRef = useRef<HTMLUListElement>(null)
  const reducedMotion = usePrefersReducedMotion()

  useSmoothScroll(reducedMotion)
  useRipples(reducedMotion)

  const { scrollYProgress } = useScroll()
  const progressSpring = useSpring(scrollYProgress, { stiffness: 120, damping: 24, mass: 0.4 })
  const ringOffset = useTransform(progressSpring, [0, 1], [138, 0])

  // Hero pointer parallax (springs, multiple depths via --depth).
  const px = useMotionValue(0)
  const py = useMotionValue(0)
  const spx = useSpring(px, { stiffness: 60, damping: 16 })
  const spy = useSpring(py, { stiffness: 60, damping: 16 })
  useEffect(() => spx.on('change', (v) =>
    heroRef.current?.style.setProperty('--parallax-x', `${v}px`)), [spx])
  useEffect(() => spy.on('change', (v) =>
    heroRef.current?.style.setProperty('--parallax-y', `${v}px`)), [spy])

  // Header hide on scroll down / show on up + back-to-top visibility.
  useEffect(() => {
    let lastY = window.scrollY
    let ticking = false
    const onScroll = () => {
      if (ticking) return
      ticking = true
      window.requestAnimationFrame(() => {
        const y = window.scrollY
        setHeaderHidden(y > 520 && y > lastY + 4)
        if (y < lastY - 4 || y <= 520) setHeaderHidden(false)
        setShowBackToTop(y > 800)
        lastY = y
        ticking = false
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Active nav section.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) setActiveSection(e.target.id)
      }),
      { rootMargin: '-38% 0px -55% 0px' },
    )
    NAV.forEach(([id]) => {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [])

  // Words: scroll-scrubbed lighting (scale/opacity/colour), sticky heading.
  useEffect(() => {
    if (reducedMotion || !wordsRef.current) return
    const words = gsap.utils.toArray<HTMLElement>('.word-row', wordsRef.current)
    const tween = gsap.fromTo(words,
      { opacity: 0.16, x: 44, scale: 0.94 },
      {
        opacity: 1, x: 0, scale: 1, stagger: 0.35, ease: 'none',
        scrollTrigger: {
          trigger: wordsRef.current, start: 'top 82%', end: 'bottom 45%', scrub: 0.5,
        },
      })
    return () => { tween.scrollTrigger?.kill(); tween.kill() }
  }, [reducedMotion])

  // Honest API status: demo data immediately; API only upgrades the pill.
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

  const activeCategory = categories.find((c) => c.category === openCategory)

  // Modal: focus in, trap Tab, Escape closes, focus returns to trigger.
  useEffect(() => {
    if (!openCategory) return
    const dialog = dialogRef.current
    const focusTimer = window.setTimeout(
      () => dialog?.querySelector<HTMLElement>('button')?.focus(), 60)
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
      window.clearTimeout(focusTimer)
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
        await new Promise((resolve) => window.setTimeout(resolve, 260))
        setResult(predictSentiment(trimmed))
      }
      setResultKey((k) => k + 1)
    } catch {
      setApiState('offline')
      setResult(predictSentiment(trimmed))
      setResultKey((k) => k + 1)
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

  const heroCards = DEMO_SNIPPETS.slice(0, 4)

  return (
    <>
      <Loader reducedMotion={reducedMotion} />
      <Cursor reducedMotion={reducedMotion} />
      <a className="skip-link" href="#main">Skip to content</a>
      <motion.div className="scroll-progress" aria-hidden="true"
        style={{ scaleX: reducedMotion ? scrollYProgress : progressSpring }} />

      <motion.header
        className="site-header"
        animate={{ y: headerHidden && !reducedMotion ? '-110%' : '0%' }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      >
        <a className="brand" href="#top" aria-label="AK Project Muse home">
          <motion.span className="brand-mark" aria-hidden="true"
            whileHover={reducedMotion ? undefined : { rotate: -8, scale: 1.1 }}
            whileTap={reducedMotion ? undefined : { scale: 0.9 }}>AK</motion.span>
          <span>AK Project <strong>Muse</strong></span>
        </a>
        <nav aria-label="Sections">
          {NAV.map(([id, label]) => (
            <a key={id} href={`#${id}`}
              className={activeSection === id ? 'is-active' : ''}
              aria-current={activeSection === id ? 'true' : undefined}>
              {label}
              {activeSection === id && (
                <motion.span layoutId="nav-underline" className="nav-underline"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }} />
              )}
            </a>
          ))}
        </nav>
        <span className={`api-pill api-${apiState}`} role="status">
          <span className="api-dot" aria-hidden="true" />{apiLabel}
        </span>
      </motion.header>

      <main id="main">
        {/* ---------- Hero ---------- */}
        <section className="hero" id="top" aria-labelledby="hero-heading" ref={heroRef}
          onPointerMove={(e) => {
            if (reducedMotion || e.pointerType !== 'mouse' || !heroRef.current) return
            const rect = heroRef.current.getBoundingClientRect()
            px.set(((e.clientX - rect.left) / rect.width - 0.5) * 26)
            py.set(((e.clientY - rect.top) / rect.height - 0.5) * 18)
          }}
          onPointerLeave={() => { px.set(0); py.set(0) }}
        >
          <div className="aurora" aria-hidden="true">
            <span className="aurora-blob blob-teal" />
            <span className="aurora-blob blob-amber" />
            <span className="aurora-blob blob-red" />
            <span className="grain" />
          </div>
          <div className="hero-copy">
            <motion.p className="eyebrow"
              initial={reducedMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.95, duration: 0.6 }}>
              Campus feedback · motion experience · Muse edition
            </motion.p>
            <h1 id="hero-heading">
              <span className="line-mask"><motion.span className="line-inner"
                initial={reducedMotion ? false : { y: '112%' }} animate={{ y: 0 }}
                transition={{ delay: 1.0, duration: 0.95, ease: [0.22, 1, 0.36, 1] }}>
                Student voices,
              </motion.span></span>
              <span className="line-mask"><motion.span className="line-inner"
                initial={reducedMotion ? false : { y: '112%' }} animate={{ y: 0 }}
                transition={{ delay: 1.14, duration: 0.95, ease: [0.22, 1, 0.36, 1] }}>
                <em>made visible.</em>
              </motion.span></span>
            </h1>
            <motion.p className="lede"
              initial={reducedMotion ? false : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.3, duration: 0.7 }}>
              Scroll, and watch messy campus comments sort themselves into
              sentiment — what students praise, what frustrates them, and the
              words that give it away.
            </motion.p>
            <motion.div className="hero-actions"
              initial={reducedMotion ? false : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.42, duration: 0.7 }}>
              <Magnetic reducedMotion={reducedMotion}>
                <motion.a className="btn btn-primary" href="#playground" data-ripple data-cursor="try"
                  whileTap={reducedMotion ? undefined : { scale: 0.94 }}>
                  Try the playground
                </motion.a>
              </Magnetic>
              <Magnetic reducedMotion={reducedMotion}>
                <motion.a className="btn btn-ghost" href="#story" data-ripple data-cursor="scroll"
                  whileTap={reducedMotion ? undefined : { scale: 0.94 }}>
                  Scroll the story ↓
                </motion.a>
              </Magnetic>
            </motion.div>
            <motion.div className="hero-stats"
              initial={reducedMotion ? false : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.55, duration: 0.7 }}>
              <div>
                <strong><Counter value={ORIGINAL_PROJECT.reviews} reducedMotion={reducedMotion} /></strong>
                <span>reviews in the original project</span>
              </div>
              <div>
                <strong><Counter value={ORIGINAL_PROJECT.opinions} reducedMotion={reducedMotion} /></strong>
                <span>annotated opinions</span>
              </div>
              <div>
                <strong><Counter value={overview.total} reducedMotion={reducedMotion} /></strong>
                <span>demo comments on this page</span>
              </div>
            </motion.div>
            <p className="honesty-note">
              This edition runs on a clearly labelled built-in demo dataset, so it
              works instantly with no backend. Original project figures are
              attributed separately below.
            </p>
          </div>

          <div className="hero-cards" aria-label="Example demo review cards">
            {heroCards.map((s, i) => (
              <motion.article key={s.text}
                className={`float-card card-${s.label}`}
                style={{
                  animationDelay: `${i * 0.7}s`,
                  ['--depth' as string]: `${(i % 2 === 0 ? 1 : -0.75) * (0.55 + i * 0.3)}`,
                }}
                initial={reducedMotion ? false : {
                  opacity: 0, y: 90, rotate: i % 2 ? 9 : -9, scale: 0.85,
                }}
                animate={{ opacity: 1, y: 0, rotate: i % 2 ? 1.6 : -1.6, scale: 1 }}
                transition={{
                  delay: 1.25 + i * 0.14, type: 'spring', stiffness: 120, damping: 15,
                }}
                whileHover={reducedMotion ? undefined : { scale: 1.045, rotate: 0, zIndex: 5 }}
                whileTap={reducedMotion ? undefined : { scale: 0.96 }}
              >
                <span className={`chip chip-${s.label}`}>{s.label}</span>
                <p>“{s.text}”</p>
                <small>{s.category} · demo example</small>
              </motion.article>
            ))}
          </div>

          <motion.a className="scroll-cue" href="#story" aria-label="Scroll to the story"
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }} transition={{ delay: 2.1, duration: 0.8 }}>
            <span className="scroll-cue-mouse" aria-hidden="true"><span /></span>
            scroll
          </motion.a>
        </section>

        {/* ---------- Marquees ---------- */}
        <div className="marquee-stack" aria-hidden="true">
          <div className="marquee">
            <div className="marquee-track">
              {[0, 1].map((copy) => (
                <span key={copy}>
                  {keywords.slice(0, 10).map((k) => (
                    <span key={k.word} className="marquee-word">{k.word} <i>✦</i> </span>
                  ))}
                </span>
              ))}
            </div>
          </div>
          <div className="marquee marquee-reverse">
            <div className="marquee-track">
              {[0, 1].map((copy) => (
                <span key={copy}>
                  {['positive', 'neutral', 'negative', 'teaching', 'facilities', 'support', 'campus life', 'food & housing'].map((w) => (
                    <span key={w} className="marquee-word">{w} <i>✦</i> </span>
                  ))}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* ---------- Pinned scroll story ---------- */}
        <Story reducedMotion={reducedMotion} />

        {/* ---------- 3D coverflow carousel ---------- */}
        <Carousel reducedMotion={reducedMotion} />

        {/* ---------- Sentiment ---------- */}
        <section className="section section-alt" id="sentiment" aria-labelledby="sentiment-heading">
          <span className="bg-word" aria-hidden="true">sentiment</span>
          <Reveal>
            <p className="eyebrow">04 · Sentiment overview · demo dataset</p>
            <h2 id="sentiment-heading">The mood, at a <em>glance</em></h2>
            <p className="section-lede">
              {overview.total} invented demo comments, labelled by hand for this
              edition. Positive, neutral and negative are all shown — neutral is
              never hidden inside the other two.
            </p>
          </Reveal>
          <div className="sentiment-grid">
            <Reveal variant="pop"><Donut percent={overview.percent} reducedMotion={reducedMotion} /></Reveal>
            <Reveal delay={0.12}>
              <div className="bars">
                {LABELS.map((label, i) => (
                  <div key={label} className="bar-row">
                    <span className="bar-label">{label}</span>
                    <div className="bar-track" role="img"
                      aria-label={`${label}: ${overview.counts[label]} of ${overview.total} demo comments, ${overview.percent[label]} percent`}>
                      <motion.div className={`bar-fill fill-${label}`}
                        initial={reducedMotion ? false : { width: 0 }}
                        whileInView={{ width: `${overview.percent[label]}%` }}
                        viewport={{ once: true, amount: 0.7 }}
                        transition={{ duration: 1.15, delay: i * 0.16, ease: [0.22, 1, 0.36, 1] }} />
                    </div>
                    <span className="bar-value">
                      <Counter value={overview.counts[label]} reducedMotion={reducedMotion} />
                      {' · '}
                      <Counter value={overview.percent[label]} suffix="%" decimals={1}
                        reducedMotion={reducedMotion} />
                    </span>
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

          <ol className="steps">
            {[
              ['Collect', 'Student comments arrive as short, messy, honest text — praise, complaints and everything between.'],
              ['Classify', 'Each comment is scored for sentiment and grouped by topic: teaching, facilities, food, support, campus life.'],
              ['Explain', 'Every prediction shows the exact words that drove it, so the result can be questioned, not just trusted.'],
            ].map(([title, body], i) => (
              <Reveal key={title} delay={i * 0.13} variant="tilt">
                <motion.li className="step-card"
                  whileHover={reducedMotion ? undefined : { y: -8, rotate: i === 1 ? 0 : i === 0 ? -0.8 : 0.8 }}
                  whileTap={reducedMotion ? undefined : { scale: 0.97 }}>
                  <motion.span className="step-number" aria-hidden="true"
                    initial={reducedMotion ? false : { scale: 0, rotate: -40 }}
                    whileInView={{ scale: 1, rotate: 0 }}
                    viewport={{ once: true, amount: 0.7 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 13, delay: 0.15 + i * 0.13 }}>
                    {i + 1}
                  </motion.span>
                  <h3>{title}</h3><p>{body}</p>
                </motion.li>
              </Reveal>
            ))}
          </ol>
        </section>

        {/* ---------- Categories ---------- */}
        <section className="section" id="categories" aria-labelledby="categories-heading">
          <span className="bg-word bg-word-right" aria-hidden="true">categories</span>
          <Reveal>
            <p className="eyebrow">05 · Categories · demo dataset</p>
            <h2 id="categories-heading">Where the feedback <em>lands</em></h2>
            <p className="section-lede">Tap a category — it springs open with its demo comments and sentiment mix.</p>
          </Reveal>
          <div className="category-grid">
            {categories.map((c, i) => (
              <Reveal key={c.category} delay={i * 0.08} variant="pop">
                <motion.button type="button" className="category-card tilt-card"
                  aria-haspopup="dialog" data-ripple data-cursor="open"
                  onPointerMove={reducedMotion ? undefined : (e) => handleTilt(e)}
                  onPointerLeave={resetTilt}
                  whileTap={reducedMotion ? undefined : { scale: 0.95 }}
                  onClick={(e) => { lastTriggerRef.current = e.currentTarget; setOpenCategory(c.category) }}>
                  <motion.span layoutId={`cat-title-${c.category}`} className="category-name">
                    {c.category}
                  </motion.span>
                  <span className="category-total">{c.total} demo comments</span>
                  <span className="mini-bars" aria-hidden="true">
                    {LABELS.map((label, j) => (
                      <motion.span key={label} className={`mini-bar fill-${label}`}
                        initial={reducedMotion ? false : { width: 0 }}
                        whileInView={{ width: `${c.total ? (100 * c.counts[label]) / c.total : 0}%` }}
                        viewport={{ once: true, amount: 0.7 }}
                        transition={{ duration: 0.9, delay: 0.15 + j * 0.12, ease: [0.22, 1, 0.36, 1] }} />
                    ))}
                  </span>
                  <span className="category-mix">
                    {c.counts.positive} positive · {c.counts.neutral} neutral · {c.counts.negative} negative
                  </span>
                  <span className="category-cta">Tap to open →</span>
                </motion.button>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ---------- Words (scroll-scrubbed) ---------- */}
        <section className="section words-section" id="words" aria-labelledby="words-heading">
          <div className="words-grid">
            <div className="words-sticky">
              <Reveal>
                <p className="eyebrow">06 · Words · demo dataset</p>
                <h2 id="words-heading">Words that keep <em>coming up</em></h2>
                <p className="section-lede">
                  Keep scrolling — each phrase lights up as it reaches you,
                  sized by how often it appears in the demo set.
                </p>
              </Reveal>
            </div>
            <ul className="word-list" ref={wordsRef}>
              {keywords.map((k) => (
                <li key={k.word} className="word-row"
                  style={{ fontSize: `${1.35 + k.count * 0.55}rem` }}>
                  <span className="word-text">{k.word}</span>
                  <span className="word-count">×{k.count}</span>
                  <span className="word-bar" aria-hidden="true">
                    <span style={{ width: `${Math.min(100, k.count * 34)}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ---------- Playground ---------- */}
        <section className="section section-alt" id="playground" aria-labelledby="playground-heading">
          <span className="bg-word" aria-hidden="true">playground</span>
          <Reveal>
            <p className="eyebrow">07 · Prediction playground</p>
            <h2 id="playground-heading">Type a comment. <em>Watch it get scored.</em></h2>
            <p className="section-lede">
              Runs instantly in your browser{API_URL ? ', or via the API when connected' : ''}.
              The scorer is a transparent word list — every matched word is shown.
            </p>
          </Reveal>
          <Reveal variant="clip">
            <div className="playground">
              <label htmlFor="comment-input">Your student comment</label>
              <textarea id="comment-input" rows={4} maxLength={1000} value={text}
                placeholder="e.g. The lectures are clear and the library is a great place to study."
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') void runPrediction(text)
                }} />
              <div className="playground-meta">
                <span>{text.length}/1000 · Ctrl+Enter to predict</span>
              </div>
              <div className="example-chips" aria-label="Example comments">
                {EXAMPLES.map((example, i) => (
                  <motion.button key={example} type="button" className="example-chip"
                    data-ripple data-cursor="tap"
                    initial={reducedMotion ? false : { opacity: 0, y: 22, scale: 0.92 }}
                    whileInView={{ opacity: 1, y: 0, scale: 1 }}
                    viewport={{ once: true, amount: 0.6 }}
                    transition={{ delay: i * 0.09, type: 'spring', stiffness: 260, damping: 18 }}
                    whileHover={reducedMotion ? undefined : { y: -3, scale: 1.02 }}
                    whileTap={reducedMotion ? undefined : { scale: 0.94 }}
                    onClick={() => { setText(example); void runPrediction(example) }}>
                    {example}
                  </motion.button>
                ))}
              </div>
              <Magnetic reducedMotion={reducedMotion} strength={0.22}>
                <motion.button type="button" className="btn btn-primary" disabled={busy}
                  data-ripple data-cursor="predict"
                  whileTap={reducedMotion ? undefined : { scale: 0.93 }}
                  onClick={() => void runPrediction(text)}>
                  {busy ? (
                    <span className="scoring-dots" aria-label="Scoring">
                      Scoring<span>.</span><span>.</span><span>.</span>
                    </span>
                  ) : 'Predict sentiment'}
                </motion.button>
              </Magnetic>
              <div aria-live="polite" aria-atomic="true">
                <AnimatePresence mode="wait">
                  {error ? (
                    <motion.p key="error" className="playground-error" role="alert"
                      initial={reducedMotion ? false : { opacity: 0, x: -8 }}
                      animate={reducedMotion ? { opacity: 1 } : { opacity: 1, x: [0, -7, 7, -4, 4, 0] }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.45 }}>
                      {error}
                    </motion.p>
                  ) : result ? (
                    <motion.div key={resultKey}
                      className={`result result-${result.label}`}
                      initial={reducedMotion ? false : {
                        opacity: 0, y: 34, scale: 0.96,
                        rotate: result.label === 'negative' ? -0.6 : 0.6,
                      }}
                      animate={reducedMotion ? { opacity: 1 } : {
                        opacity: 1, y: 0, scale: 1, rotate: 0,
                        x: result.label === 'negative' ? [0, -9, 9, -5, 5, 0] : 0,
                      }}
                      exit={{ opacity: 0, y: -14, transition: { duration: 0.18 } }}
                      transition={{ type: 'spring', stiffness: 210, damping: 20 }}
                    >
                      {result.label === 'positive' && !reducedMotion && (
                        <span className="confetti" aria-hidden="true">
                          {Array.from({ length: 42 }, (_, i) => (
                            <span key={i} className={`confetti-piece piece-${i % 3}`}
                              style={{
                                left: `${(i * 37) % 100}%`,
                                animationDelay: `${(i % 9) * 80}ms`,
                                ['--drift' as string]: `${((i * 53) % 121) - 60}px`,
                                ['--spin' as string]: `${360 + ((i * 71) % 540)}deg`,
                              }} />
                          ))}
                        </span>
                      )}
                      <p className="result-headline">
                        <motion.span className={`chip chip-${result.label}`}
                          initial={reducedMotion ? false : { scale: 0, rotate: -14 }}
                          animate={{ scale: 1, rotate: 0 }}
                          transition={{ type: 'spring', stiffness: 340, damping: 13, delay: 0.1 }}>
                          {result.label}
                        </motion.span>
                        <strong>
                          <Counter value={Math.round(result.confidence * 100)} suffix="%"
                            reducedMotion={reducedMotion} /> confidence
                        </strong>
                        <span>· topic: {result.category}</span>
                      </p>
                      <div className="bars">
                        {LABELS.map((label, i) => (
                          <div key={label} className="bar-row">
                            <span className="bar-label">{label}</span>
                            <div className="bar-track">
                              <motion.div className={`bar-fill fill-${label}`}
                                initial={reducedMotion ? false : { width: 0 }}
                                animate={{ width: `${Math.round(result.probabilities[label] * 100)}%` }}
                                transition={{ duration: 0.95, delay: 0.12 + i * 0.13, ease: [0.22, 1, 0.36, 1] }} />
                            </div>
                            <span className="bar-value">
                              <Counter value={Math.round(result.probabilities[label] * 100)}
                                suffix="%" reducedMotion={reducedMotion} />
                            </span>
                          </div>
                        ))}
                      </div>
                      {result.matchedWords.length > 0 ? (
                        <p className="matched">
                          Words that drove this:{' '}
                          {result.matchedWords.map((m, i) => (
                            <motion.span key={i}
                              className={`matched-word matched-${m.polarity}`}
                              initial={reducedMotion ? false : { opacity: 0, scale: 0.5, y: 10 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              transition={{ delay: 0.35 + i * 0.09, type: 'spring', stiffness: 380, damping: 14 }}>
                              {m.negated ? 'not ' : ''}{m.word} ({m.contribution > 0 ? '+' : ''}{m.contribution})
                            </motion.span>
                          ))}
                        </p>
                      ) : (
                        <p className="matched">No sentiment words matched, so this reads as neutral.</p>
                      )}
                      <p className="fine-print">{result.method}. {result.disclaimer}</p>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            </div>
          </Reveal>
        </section>

        {/* ---------- Model ---------- */}
        <section className="section section-dark" id="model" aria-labelledby="model-heading">
          <span className="bg-word bg-word-dark" aria-hidden="true">honesty</span>
          <Reveal>
            <p className="eyebrow eyebrow-light">08 · Model &amp; honesty</p>
            <h2 id="model-heading">Two different things, <em>labelled clearly</em></h2>
          </Reveal>
          <div className="model-grid">
            <Reveal variant="tilt">
              <motion.article className="model-card"
                whileHover={reducedMotion ? undefined : { y: -7, rotate: -0.5 }}>
                <h3>This Muse edition</h3>
                <ul>
                  <li>Transparent lexicon scorer with negation (“not good”) and intensifier (“very good”) handling.</li>
                  <li>Built-in invented demo dataset — works with no backend, no cold start, no false zeros.</li>
                  <li>Optional FastAPI backend mirrors the same endpoints and scoring.</li>
                  <li>Limitations: sarcasm and mixed reviews can be misread; neutral is hardest for a word list.</li>
                </ul>
              </motion.article>
            </Reveal>
            <Reveal delay={0.12} variant="tilt">
              <motion.article className="model-card"
                whileHover={reducedMotion ? undefined : { y: -7, rotate: 0.5 }}>
                <h3>Original project (Aravind, built with Claude)</h3>
                <ul>
                  <li>
                    <Counter value={ORIGINAL_PROJECT.reviews} reducedMotion={reducedMotion} /> reviews ·{' '}
                    <Counter value={ORIGINAL_PROJECT.opinions} reducedMotion={reducedMotion} /> annotated opinions.
                  </li>
                  <li>Review-level sentiment: {ORIGINAL_PROJECT.percent.positive}% positive, {ORIGINAL_PROJECT.percent.neutral}% neutral, {ORIGINAL_PROJECT.percent.negative}% negative.</li>
                  <li>
                    Trained model:{' '}
                    <Counter value={ORIGINAL_PROJECT.accuracyPercent} suffix="%" decimals={1}
                      reducedMotion={reducedMotion} /> accuracy,{' '}
                    <Counter value={ORIGINAL_PROJECT.macroF1} decimals={3}
                      reducedMotion={reducedMotion} /> macro F1.
                  </li>
                  <li>Those metrics belong to the original trained model — not to this demo.</li>
                </ul>
              </motion.article>
            </Reveal>
          </div>
          <Reveal variant="clip">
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
        <Reveal>
          <p className="footer-big">AK Project <em>Muse</em></p>
          <p>An improved edition of Aravind’s Campus Feedback Motion Experience. The original repository is untouched.</p>
          <p>
            Dataset attribution (original project): {ORIGINAL_PROJECT.dataset}, licensed{' '}
            {ORIGINAL_PROJECT.licence}. Demo comments on this page are invented examples.
          </p>
          <p>Built by Aravind · Muse edition · scroll, tap, play</p>
        </Reveal>
      </footer>

      <motion.button type="button"
        className={`back-to-top ${showBackToTop ? 'is-shown' : ''}`}
        aria-label="Back to top" aria-hidden={!showBackToTop}
        tabIndex={showBackToTop ? 0 : -1}
        data-ripple
        whileTap={reducedMotion ? undefined : { scale: 0.88 }}
        onClick={() => window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' })}>
        <svg className="top-ring" viewBox="0 0 48 48" aria-hidden="true">
          <circle cx="24" cy="24" r="22" className="top-ring-track" />
          <motion.circle cx="24" cy="24" r="22" className="top-ring-fill"
            strokeDasharray="138" style={{ strokeDashoffset: ringOffset }} />
        </svg>
        <span aria-hidden="true">↑</span>
      </motion.button>

      <AnimatePresence>
        {activeCategory && (
          <motion.div className="dialog-backdrop"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.25 }}
            onClick={() => setOpenCategory(null)}>
            <motion.div ref={dialogRef} className="dialog" role="dialog" aria-modal="true"
              aria-labelledby="dialog-title"
              initial={reducedMotion ? false : { opacity: 0, y: 70, scale: 0.92, rotate: -1.2 }}
              animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 50, scale: 0.94, rotate: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 24 }}
              onClick={(e) => e.stopPropagation()}>
              <div className="dialog-head">
                <motion.h3 id="dialog-title" layoutId={`cat-title-${activeCategory.category}`}>
                  {activeCategory.category}
                </motion.h3>
                <motion.button type="button" className="dialog-close"
                  aria-label="Close category details" data-ripple
                  whileHover={reducedMotion ? undefined : { rotate: 90, scale: 1.08 }}
                  whileTap={reducedMotion ? undefined : { scale: 0.88 }}
                  onClick={() => setOpenCategory(null)}>✕</motion.button>
              </div>
              <div className="mini-bars dialog-bars" aria-hidden="true">
                {LABELS.map((label, i) => (
                  <motion.span key={label} className={`mini-bar fill-${label}`}
                    initial={reducedMotion ? false : { width: 0 }}
                    animate={{
                      width: `${activeCategory.total
                        ? (100 * activeCategory.counts[label]) / activeCategory.total : 0}%`,
                    }}
                    transition={{ duration: 0.8, delay: 0.15 + i * 0.12, ease: [0.22, 1, 0.36, 1] }} />
                ))}
              </div>
              <p>
                {activeCategory.counts.positive} positive · {activeCategory.counts.neutral} neutral ·{' '}
                {activeCategory.counts.negative} negative (demo dataset)
              </p>
              <ul className="dialog-list">
                {activeCategory.examples.map((s, i) => (
                  <motion.li key={s.text}
                    initial={reducedMotion ? false : { opacity: 0, x: -26 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.18 + i * 0.09, type: 'spring', stiffness: 280, damping: 20 }}>
                    <span className={`chip chip-${s.label}`}>{s.label}</span> “{s.text}”
                  </motion.li>
                ))}
              </ul>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
