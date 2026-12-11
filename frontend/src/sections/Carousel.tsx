import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { DEMO_SNIPPETS, LABELS } from '../lib/demoData'
import type { Label } from '../lib/sentiment'
import { Reveal } from '../motion/motion'

type Filter = 'all' | Label

/*
 * 3D coverflow carousel (CSS 3D — far lighter than a WebGL scene,
 * crisp text, trivial fallback). Drag, swipe, tap a side card, use
 * arrow buttons or keyboard arrows. Auto-advances, pausing on
 * hover / focus / hidden tab / reduced motion.
 */
export default function Carousel({ reducedMotion }: { reducedMotion: boolean }) {
  const [filter, setFilter] = useState<Filter>('all')
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const dragRef = useRef<{ startX: number; moved: boolean } | null>(null)

  const items = useMemo(
    () => DEMO_SNIPPETS.filter((s) => filter === 'all' || s.label === filter),
    [filter],
  )
  const count = items.length
  const go = useCallback(
    (next: number) => setIndex(((next % count) + count) % count),
    [count],
  )

  useEffect(() => { setIndex(0) }, [filter])

  useEffect(() => {
    if (reducedMotion || paused || count < 2) return
    const id = window.setInterval(() => {
      if (!document.hidden) setIndex((i) => (i + 1) % count)
    }, 3400)
    return () => window.clearInterval(id)
  }, [reducedMotion, paused, count])

  const offsetFor = (i: number) => {
    let offset = i - index
    if (offset > count / 2) offset -= count
    if (offset < -count / 2) offset += count
    return offset
  }

  return (
    <section className="section carousel-section" id="dataset" aria-labelledby="dataset-heading">
      <Reveal>
        <p className="eyebrow">03 · The dataset in motion</p>
        <h2 id="dataset-heading">Colour is the <em>dataset</em></h2>
        <p className="section-lede">
          Drag, swipe or tap through the demo comments. Filter by mood and
          watch the ring reshuffle.
        </p>
      </Reveal>

      <Reveal delay={0.08}>
        <div className="filter-tabs" role="tablist" aria-label="Filter carousel by sentiment">
          {(['all', ...LABELS] as const).map((value) => (
            <button
              key={value} role="tab" aria-selected={filter === value}
              className={filter === value ? 'tab is-active' : 'tab'}
              data-ripple data-cursor="tap"
              onClick={() => setFilter(value)}
            >
              {filter === value && (
                <motion.span layoutId="carousel-tab-pill" className="tab-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }} />
              )}
              <span className="tab-label">{value === 'all' ? 'All' : value}</span>
            </button>
          ))}
        </div>
      </Reveal>

      <div
        className="coverflow"
        role="region" aria-roledescription="carousel"
        aria-label="Demo review cards carousel. Use left and right arrow keys to browse."
        tabIndex={0}
        data-cursor="drag"
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1) }
          if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1) }
        }}
        onPointerEnter={() => setPaused(true)}
        onPointerLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        onPointerDown={(e) => { dragRef.current = { startX: e.clientX, moved: false } }}
        onPointerMove={(e) => {
          if (!dragRef.current) return
          const dx = e.clientX - dragRef.current.startX
          if (Math.abs(dx) > 56) {
            go(index + (dx < 0 ? 1 : -1))
            dragRef.current = { startX: e.clientX, moved: true }
          }
        }}
        onPointerUp={() => { dragRef.current = null }}
        onPointerCancel={() => { dragRef.current = null }}
      >
        <div className="coverflow-stage">
          {items.map((s, i) => {
            const offset = offsetFor(i)
            const abs = Math.abs(offset)
            const visible = abs <= 3
            return (
              <motion.button
                key={`${filter}-${s.text}`}
                type="button"
                className={`cover-card card-${s.label} ${offset === 0 ? 'is-centre' : ''}`}
                aria-label={offset === 0
                  ? `Current card: ${s.label}, ${s.category}. ${s.text}`
                  : `Show card: ${s.label}, ${s.category}. ${s.text}`}
                aria-hidden={!visible}
                data-cursor={offset === 0 ? 'drag' : 'tap'}
                tabIndex={visible ? 0 : -1}
                initial={false}
                animate={{
                  x: `calc(-50% + ${offset * 62}%)`,
                  y: '-50%',
                  rotateY: offset * -36,
                  rotateZ: offset * 2.5,
                  scale: offset === 0 ? 1 : Math.max(0.72, 1 - abs * 0.11),
                  opacity: visible ? (offset === 0 ? 1 : Math.max(0.25, 1 - abs * 0.28)) : 0,
                  zIndex: 20 - abs,
                  filter: offset === 0 ? 'saturate(1)' : `saturate(${Math.max(0.35, 1 - abs * 0.25)})`,
                }}
                transition={reducedMotion
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 210, damping: 26, mass: 0.9 }}
                whileTap={reducedMotion ? undefined : { scale: offset === 0 ? 0.97 : 0.9 }}
                onClick={() => go(i)}
              >
                <span className={`chip chip-${s.label}`}>{s.label}</span>
                <span className="cover-text">“{s.text}”</span>
                <small>{s.category} · demo example</small>
                {offset === 0 && <span className="cover-shine" aria-hidden="true" />}
              </motion.button>
            )
          })}
        </div>

        <div className="coverflow-controls">
          <motion.button type="button" className="round-btn" aria-label="Previous card"
            data-ripple whileTap={reducedMotion ? undefined : { scale: 0.88 }}
            onClick={() => go(index - 1)}>←</motion.button>
          <div className="coverflow-dots" aria-hidden="true">
            {items.map((s, i) => (
              <span key={s.text} className={`cover-dot ${i === index ? 'is-active' : ''} dot-${s.label}`} />
            ))}
          </div>
          <motion.button type="button" className="round-btn" aria-label="Next card"
            data-ripple whileTap={reducedMotion ? undefined : { scale: 0.88 }}
            onClick={() => go(index + 1)}>→</motion.button>
        </div>
        <p className="sr-only" aria-live="polite">
          Card {index + 1} of {count}: {items[index]?.label}, {items[index]?.category}
        </p>
      </div>
    </section>
  )
}
