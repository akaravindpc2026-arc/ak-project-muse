import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useInView, useMotionValue, useSpring } from 'framer-motion'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'

gsap.registerPlugin(ScrollTrigger)
export { gsap, ScrollTrigger }

/* ------------------------------------------------------------------ */
/* Reduced-motion + pointer capability                                 */
/* ------------------------------------------------------------------ */
export function usePrefersReducedMotion() {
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

export function useFinePointer() {
  const [fine, setFine] = useState(
    () => typeof window !== 'undefined' &&
      window.matchMedia('(pointer: fine)').matches,
  )
  useEffect(() => {
    const mq = window.matchMedia('(pointer: fine)')
    const onChange = () => setFine(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return fine
}

export function useIsSmallScreen() {
  const [small, setSmall] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 760,
  )
  useEffect(() => {
    const onResize = () => setSmall(window.innerWidth < 760)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return small
}

/* ------------------------------------------------------------------ */
/* Lenis smooth scrolling, synced with GSAP ScrollTrigger.             */
/* Anchor clicks glide instead of jumping. Fully off for reduced       */
/* motion (native scrolling + native anchor behaviour).                */
/* ------------------------------------------------------------------ */
export function useSmoothScroll(reducedMotion: boolean) {
  useEffect(() => {
    if (reducedMotion) return
    const lenis = new Lenis({ duration: 1.15, smoothWheel: true })
    lenis.on('scroll', ScrollTrigger.update)
    const tick = (time: number) => lenis.raf(time * 1000)
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)

    const onClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href^="#"]')
      if (!anchor) return
      const id = anchor.getAttribute('href')
      if (!id || id === '#') return
      const target = document.querySelector(id)
      if (!target) return
      e.preventDefault()
      lenis.scrollTo(target as HTMLElement, { offset: -64, duration: 1.25 })
      window.history.replaceState(null, '', id)
    }
    document.addEventListener('click', onClick)
    // Let ScrollTrigger measure after fonts/layout settle.
    const refresh = window.setTimeout(() => ScrollTrigger.refresh(), 350)
    return () => {
      window.clearTimeout(refresh)
      document.removeEventListener('click', onClick)
      gsap.ticker.remove(tick)
      lenis.destroy()
    }
  }, [reducedMotion])
}

/* ------------------------------------------------------------------ */
/* Intro loader curtain: counts 0 -> 100 in ~0.9s, then lifts with a  */
/* curved wipe. Content is rendered underneath from the first frame,   */
/* so nothing is blocked if animation hiccups. Skipped entirely for    */
/* reduced motion.                                                     */
/* ------------------------------------------------------------------ */
export function Loader({ reducedMotion }: { reducedMotion: boolean }) {
  const [count, setCount] = useState(0)
  const [gone, setGone] = useState(reducedMotion)

  useEffect(() => {
    if (reducedMotion) { setGone(true); return }
    const start = performance.now()
    const duration = 900
    let raf = 0
    const step = (now: number) => {
      const t = Math.min((now - start) / duration, 1)
      // easeOutExpo-ish so the last numbers feel like they land
      setCount(Math.round((1 - Math.pow(2, -10 * t)) * 100))
      if (t < 1) raf = requestAnimationFrame(step)
      else window.setTimeout(() => setGone(true), 180)
    }
    raf = requestAnimationFrame(step)
    // Hard safety net: never trap the page behind the curtain.
    const safety = window.setTimeout(() => setGone(true), 2200)
    return () => { cancelAnimationFrame(raf); window.clearTimeout(safety) }
  }, [reducedMotion])

  return (
    <AnimatePresence>
      {!gone && (
        <motion.div
          className="loader" aria-hidden="true"
          exit={{ y: '-100%', transition: { duration: 0.85, ease: [0.83, 0, 0.17, 1] } }}
        >
          <div className="loader-top">
            <span className="loader-dots" aria-hidden="true">
              <i className="dot dot-negative" /><i className="dot dot-positive" /><i className="dot dot-neutral" />
            </span>
            <span>AK Project Muse</span>
            <span className="loader-tag">campus feedback, made visible</span>
          </div>
          <div className="loader-words" aria-hidden="true">
            {['collect', 'classify', 'explain'].map((w, i) => (
              <motion.span key={w}
                initial={{ y: '110%' }} animate={{ y: 0 }}
                transition={{ delay: 0.12 + i * 0.16, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
                {w}{i < 2 ? ' · ' : ''}
              </motion.span>
            ))}
          </div>
          <div className="loader-count">
            <span>{count}</span><span className="loader-pct">%</span>
          </div>
          <div className="loader-bar" aria-hidden="true">
            <span style={{ transform: `scaleX(${count / 100})` }} />
          </div>
          <svg className="loader-curve" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0,0 L100,0 L100,2 Q50,14 0,2 Z" />
          </svg>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ------------------------------------------------------------------ */
/* Custom cursor: dot + lagging ring that expands and shows a label    */
/* over interactive elements. Fine pointers only, never on touch,     */
/* disabled for reduced motion. Native cursor stays visible.           */
/* ------------------------------------------------------------------ */
export function Cursor({ reducedMotion }: { reducedMotion: boolean }) {
  const dotRef = useRef<HTMLDivElement>(null)
  const ringRef = useRef<HTMLDivElement>(null)
  const labelRef = useRef<HTMLSpanElement>(null)
  const fine = useFinePointer()

  useEffect(() => {
    if (reducedMotion || !fine || !dotRef.current || !ringRef.current) return
    const dot = dotRef.current
    const ring = ringRef.current
    const dx = gsap.quickTo(dot, 'x', { duration: 0.1, ease: 'power3.out' })
    const dy = gsap.quickTo(dot, 'y', { duration: 0.1, ease: 'power3.out' })
    const rx = gsap.quickTo(ring, 'x', { duration: 0.45, ease: 'power3.out' })
    const ry = gsap.quickTo(ring, 'y', { duration: 0.45, ease: 'power3.out' })

    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY)
      gsap.to([dot, ring], { opacity: 1, duration: 0.25, overwrite: 'auto' })
    }
    const over = (e: PointerEvent) => {
      const hot = (e.target as HTMLElement | null)
        ?.closest<HTMLElement>('a, button, textarea, [data-cursor]')
      const label = hot?.dataset.cursor ?? ''
      if (labelRef.current) labelRef.current.textContent = label
      gsap.to(ring, {
        scale: label ? 2.6 : hot ? 1.8 : 1,
        backgroundColor: label ? 'rgba(23,21,18,0.88)' : 'rgba(23,21,18,0)',
        duration: 0.35, ease: 'power3.out', overwrite: 'auto',
      })
      gsap.to(dot, { scale: hot ? 0.35 : 1, duration: 0.25, overwrite: 'auto' })
    }
    const down = () => gsap.to(ring, { scale: 0.82, duration: 0.15, overwrite: 'auto' })
    const up = () => gsap.to(ring, { scale: 1, duration: 0.3, ease: 'elastic.out(1, 0.5)', overwrite: 'auto' })
    const leave = () => gsap.to([dot, ring], { opacity: 0, duration: 0.3 })

    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerover', over, { passive: true })
    window.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerover', over)
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [reducedMotion, fine])

  if (reducedMotion || !fine) return null
  return (
    <>
      <div ref={ringRef} className="cursor-ring" aria-hidden="true">
        <span ref={labelRef} className="cursor-label" />
      </div>
      <div ref={dotRef} className="cursor-dot" aria-hidden="true" />
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Magnetic wrapper: child leans toward the pointer, springs back.     */
/* ------------------------------------------------------------------ */
export function Magnetic({ children, reducedMotion, strength = 0.35 }: {
  children: ReactNode; reducedMotion: boolean; strength?: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const sx = useSpring(x, { stiffness: 180, damping: 14, mass: 0.4 })
  const sy = useSpring(y, { stiffness: 180, damping: 14, mass: 0.4 })

  if (reducedMotion) return <>{children}</>
  return (
    <motion.div
      ref={ref} className="magnetic" style={{ x: sx, y: sy }}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' || !ref.current) return
        const r = ref.current.getBoundingClientRect()
        x.set((e.clientX - (r.left + r.width / 2)) * strength)
        y.set((e.clientY - (r.top + r.height / 2)) * strength)
      }}
      onPointerLeave={() => { x.set(0); y.set(0) }}
    >
      {children}
    </motion.div>
  )
}

/* ------------------------------------------------------------------ */
/* Scroll reveal with variants. Content is visible by default in the   */
/* DOM; framer only animates transform/opacity/clip.                   */
/* ------------------------------------------------------------------ */
export function Reveal({ children, className = '', delay = 0, variant = 'rise' }: {
  children: ReactNode; className?: string; delay?: number
  variant?: 'rise' | 'clip' | 'tilt' | 'pop'
}) {
  const variants = {
    rise: { hidden: { opacity: 0, y: 44 }, show: { opacity: 1, y: 0 } },
    clip: {
      hidden: { opacity: 0, y: 30, clipPath: 'inset(0 0 55% 0 round 18px)' },
      show: { opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0 round 18px)' },
    },
    tilt: {
      hidden: { opacity: 0, y: 50, rotateX: 14, transformPerspective: 900 },
      show: { opacity: 1, y: 0, rotateX: 0, transformPerspective: 900 },
    },
    pop: { hidden: { opacity: 0, scale: 0.86, y: 24 }, show: { opacity: 1, scale: 1, y: 0 } },
  } as const
  return (
    <motion.div
      className={className}
      variants={variants[variant]}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.18 }}
      transition={{ duration: 0.85, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  )
}

/* ------------------------------------------------------------------ */
/* Counter: final value is always the accessible/DOM value; the        */
/* animated digits are aria-hidden. Never shows a false zero to AT.    */
/* ------------------------------------------------------------------ */
export function Counter({ value, suffix = '', decimals = 0, reducedMotion }: {
  value: number; suffix?: string; decimals?: number; reducedMotion: boolean
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true, amount: 0.6 })
  const [display, setDisplay] = useState(reducedMotion ? value : 0)

  useEffect(() => {
    if (!inView) return
    if (reducedMotion) { setDisplay(value); return }
    const controls = { v: 0 }
    const tween = gsap.to(controls, {
      v: value, duration: 1.5, ease: 'power3.out',
      onUpdate: () => setDisplay(controls.v),
      onComplete: () => setDisplay(value),
    })
    return () => { tween.kill() }
  }, [inView, value, reducedMotion])

  const formatted = display.toLocaleString(undefined, {
    minimumFractionDigits: decimals, maximumFractionDigits: decimals,
  })
  const finalFormatted = value.toLocaleString(undefined, {
    minimumFractionDigits: decimals, maximumFractionDigits: decimals,
  })
  return (
    <span ref={ref} className="counter">
      <span className="sr-only">{finalFormatted}{suffix}</span>
      <span aria-hidden="true">{formatted}{suffix}</span>
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Tap ripple: delegated pointerdown adds an ink span to any           */
/* [data-ripple] element. Pure decoration, removed after animation.    */
/* ------------------------------------------------------------------ */
export function useRipples(reducedMotion: boolean) {
  useEffect(() => {
    if (reducedMotion) return
    const onDown = (e: PointerEvent) => {
      const host = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-ripple]')
      if (!host) return
      const rect = host.getBoundingClientRect()
      const size = Math.max(rect.width, rect.height) * 2.2
      const ink = document.createElement('span')
      ink.className = 'ripple-ink'
      ink.style.width = ink.style.height = `${size}px`
      ink.style.left = `${e.clientX - rect.left - size / 2}px`
      ink.style.top = `${e.clientY - rect.top - size / 2}px`
      host.appendChild(ink)
      window.setTimeout(() => ink.remove(), 650)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [reducedMotion])
}

/* Pointer tilt + shine (fine pointers only; transform/opacity only). */
export function handleTilt(e: React.PointerEvent<HTMLElement>, amount = 11) {
  if (e.pointerType !== 'mouse') return
  const el = e.currentTarget
  const rect = el.getBoundingClientRect()
  const x = (e.clientX - rect.left) / rect.width
  const y = (e.clientY - rect.top) / rect.height
  el.style.setProperty('--ry', `${(x - 0.5) * amount}deg`)
  el.style.setProperty('--rx', `${(0.5 - y) * amount}deg`)
  el.style.setProperty('--mx', `${x * 100}%`)
  el.style.setProperty('--my', `${y * 100}%`)
}
export function resetTilt(e: React.PointerEvent<HTMLElement>) {
  e.currentTarget.style.setProperty('--rx', '0deg')
  e.currentTarget.style.setProperty('--ry', '0deg')
}
