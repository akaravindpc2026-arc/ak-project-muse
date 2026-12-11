import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { DEMO_SNIPPETS, LABELS, demoOverview, type Snippet } from '../lib/demoData'
import type { Label } from '../lib/sentiment'
import { Counter, gsap, useIsSmallScreen } from '../motion/motion'

type Filter = 'all' | Label

/*
 * Pinned scroll story (the signature sequence):
 *   scroll scrubs demo review cards from a scattered, rotated mess
 *   -> into three sentiment piles (positive / neutral / negative)
 *   -> out into a ring, where filter pills highlight one mood.
 * Positions are computed from the stage size and refreshed on resize.
 * Reduced motion: no pin, cards render as a calm static grid.
 */
export default function Story({ reducedMotion }: { reducedMotion: boolean }) {
  const rootRef = useRef<HTMLElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const panel1Ref = useRef<HTMLDivElement>(null)
  const panel2Ref = useRef<HTMLDivElement>(null)
  const countsRef = useRef<HTMLDivElement>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const small = useIsSmallScreen()
  const overview = useMemo(demoOverview, [])

  // Balanced subset: 4 per label on desktop, 3 per label on small screens.
  const cards = useMemo<Snippet[]>(() => {
    const perLabel = small ? 3 : 4
    return LABELS.flatMap((label) =>
      DEMO_SNIPPETS.filter((s) => s.label === label).slice(0, perLabel))
  }, [small])

  useLayoutEffect(() => {
    if (reducedMotion || !rootRef.current || !stageRef.current) return
    const stage = stageRef.current
    const cardEls = gsap.utils.toArray<HTMLElement>('.story-card', stage)
    if (!cardEls.length) return

    const ctx = gsap.context(() => {
      // Deterministic pseudo-random scatter so refreshes look identical.
      const rand = (seed: number) => {
        const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453
        return x - Math.floor(x)
      }
      const W = () => stage.clientWidth
      const H = () => stage.clientHeight
      const labelIndex = (i: number) => LABELS.indexOf(cards[i].label)
      const withinLabel = (i: number) =>
        cards.slice(0, i).filter((c) => c.label === cards[i].label).length
      const perLabel = Math.max(...LABELS.map(
        (l) => cards.filter((c) => c.label === l).length))

      const scatter = (i: number) => ({
        x: (0.08 + rand(i + 1) * 0.84) * W(),
        y: (0.06 + rand(i + 41) * 0.8) * H(),
        rotation: (rand(i + 81) - 0.5) * 44,
        scale: 0.82 + rand(i + 121) * 0.3,
      })
      const pile = (i: number) => {
        const col = [0.17, 0.5, 0.83][labelIndex(i)]
        const row = withinLabel(i)
        return {
          x: col * W() + (rand(i + 7) - 0.5) * 26,
          y: H() * (0.16 + (perLabel > 1 ? (row / (perLabel - 1)) * 0.62 : 0.3)),
          rotation: (rand(i + 17) - 0.5) * 9,
          scale: 1,
        }
      }
      const ring = (i: number) => {
        const angle = (i / cards.length) * Math.PI * 2 - Math.PI / 2
        return {
          x: W() * 0.5 + Math.cos(angle) * W() * (small ? 0.36 : 0.4),
          y: H() * 0.5 + Math.sin(angle) * H() * 0.4,
          rotation: Math.cos(angle) * 14,
          scale: small ? 0.78 : 0.88,
        }
      }
      const place = (fn: (i: number) => object) =>
        cardEls.map((_, i) => fn(i))

      gsap.set(cardEls, {
        xPercent: -50, yPercent: -50, left: 0, top: 0,
        x: (i: number) => scatter(i).x,
        y: (i: number) => scatter(i).y,
        rotation: (i: number) => scatter(i).rotation,
        scale: (i: number) => scatter(i).scale,
        opacity: 0,
      })
      gsap.set([panel1Ref.current, panel2Ref.current], { autoAlpha: 0, y: 46 })
      gsap.set(countsRef.current, { autoAlpha: 0, y: 36 })

      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: rootRef.current,
          start: 'top top',
          end: small ? '+=190%' : '+=260%',
          pin: true,
          scrub: 0.65,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      })

      // Cards fade/pop in scattered, with a gentle idle sway via rotation.
      tl.to(cardEls, {
        opacity: 1, duration: 0.14, stagger: { each: 0.012, from: 'random' },
        ease: 'power2.out',
      }, 0)
      // Phase 1: scatter -> three piles (the sort).
      tl.to(cardEls, {
        x: (i: number) => pile(i).x,
        y: (i: number) => pile(i).y,
        rotation: (i: number) => pile(i).rotation,
        scale: 1,
        duration: 0.34, stagger: { each: 0.014, from: 'start' },
        ease: 'power2.inOut',
      }, 0.1)
        .to(panel1Ref.current, { autoAlpha: 1, y: 0, duration: 0.1, ease: 'power2.out' }, 0.3)
        .to(countsRef.current, { autoAlpha: 1, y: 0, duration: 0.1, ease: 'power2.out' }, 0.32)
        .to({}, { duration: 0.1 }) // hold the piles + counts
        .to(panel1Ref.current, { autoAlpha: 0, y: -46, duration: 0.08, ease: 'power2.in' }, 0.54)
        .to(countsRef.current, { autoAlpha: 0, y: 36, duration: 0.08, ease: 'power2.in' }, 0.54)
      // Phase 2: piles -> ring.
      tl.to(cardEls, {
        x: (i: number) => ring(i).x,
        y: (i: number) => ring(i).y,
        rotation: (i: number) => ring(i).rotation,
        scale: (i: number) => ring(i).scale,
        duration: 0.3, stagger: { each: 0.012, from: 'center' },
        ease: 'power2.inOut',
      }, 0.58)
        .to(panel2Ref.current, { autoAlpha: 1, y: 0, duration: 0.1, ease: 'power2.out' }, 0.82)
        .to({}, { duration: 0.08 }) // hold the ring + filters
      void place
    }, rootRef)

    return () => ctx.revert()
  }, [reducedMotion, cards, small])

  return (
    <section
      id="story" ref={rootRef}
      className={`story ${reducedMotion ? 'story-static' : ''}`}
      aria-labelledby={reducedMotion ? 'story-heading-static' : 'story-heading'}
    >
      <div className="story-stage" ref={stageRef} aria-hidden={reducedMotion ? undefined : true}>
        {cards.map((s, i) => {
          const dimmed = filter !== 'all' && s.label !== filter
          return (
            <div key={`${s.text}-${i}`} className="story-card">
              <motion.article
                className={`story-card-inner card-${s.label}`}
                animate={reducedMotion ? undefined : {
                  opacity: dimmed ? 0.14 : 1,
                  scale: dimmed ? 0.8 : 1,
                  filter: dimmed ? 'saturate(0.2)' : 'saturate(1)',
                }}
                transition={{ type: 'spring', stiffness: 260, damping: 22 }}
              >
                <span className={`chip chip-${s.label}`}>{s.label}</span>
                <p>“{s.text}”</p>
                <small>{s.category} · demo</small>
              </motion.article>
            </div>
          )
        })}
      </div>

      {/* Panel 1: the sort + counts */}
      <div className="story-panel story-panel-top" ref={panel1Ref}>
        <p className="eyebrow">01 · Sort the noise</p>
        <h2 id="story-heading">A pile of comments.<br /><em>Three moods.</em></h2>
      </div>
      <div className="story-counts" ref={countsRef} aria-label="Demo dataset sentiment counts">
        {LABELS.map((label) => (
          <div key={label} className="story-count">
            <span className={`dot dot-${label}`} aria-hidden="true" />
            <span className="story-count-label">{label}</span>
            <strong>
              <Counter value={overview.counts[label]} reducedMotion={reducedMotion} />
            </strong>
            <span className="story-count-share">{overview.percent[label]}% of demo set</span>
          </div>
        ))}
      </div>

      {/* Panel 2: the ring + filters */}
      <div className="story-panel story-panel-bottom" ref={panel2Ref}>
        <p className="eyebrow">02 · Read them in the round</p>
        <h2>Every card is a <em>voice</em> <span aria-hidden="true">→</span></h2>
        <div className="filter-tabs story-filters" role="tablist"
          aria-label="Highlight demo cards by sentiment">
          {(['all', ...LABELS] as const).map((value) => (
            <button
              key={value} role="tab" aria-selected={filter === value}
              className={filter === value ? 'tab is-active' : 'tab'}
              data-ripple data-cursor="tap"
              onClick={() => setFilter(value)}
            >
              {filter === value && (
                <motion.span layoutId="story-tab-pill" className="tab-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }} />
              )}
              <span className="tab-label">{value === 'all' ? 'All' : value}</span>
            </button>
          ))}
        </div>
        <p className="story-note">
          Colour is each demo comment’s hand label. Tap a mood to light it up in the ring.
        </p>
      </div>

      {reducedMotion && (
        <div className="story-static-copy">
          <p className="eyebrow">01 · Sort the noise</p>
          <h2 id="story-heading-static">A pile of comments. <em>Three moods.</em></h2>
          <p>
            {overview.counts.positive} positive · {overview.counts.neutral} neutral ·{' '}
            {overview.counts.negative} negative in the demo set.
          </p>
        </div>
      )}
    </section>
  )
}
