import { useLayoutEffect, useRef } from 'react'

import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.js'

/**
 * A genuine statistic that counts up once it is visible.
 *
 * It renders the real value in the DOM, so the number, formatting and meaning do
 * not depend on the animation. On the client the layout effect replaces it with
 * 0 before the first paint, then requestAnimationFrame writes the intermediate
 * values straight to textContent. React does not re-render on every frame.
 *
 * The observer disconnects as soon as the count starts, so scrolling the number
 * in and out cannot replay it. Reduce motion, a missing observer or a missing
 * animation frame leaves the final value on screen.
 */
export default function AnimatedCounter({ value, className, duration = 1000, ...rest }) {
  const ref = useRef(null)
  const reducedMotion = usePrefersReducedMotion()
  const target = Number.isFinite(Number(value)) ? Math.max(0, Math.round(Number(value))) : 0
  const digits = String(target).length

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return undefined

    const finish = () => {
      element.textContent = String(target)
    }

    if (
      reducedMotion ||
      target === 0 ||
      typeof IntersectionObserver === 'undefined' ||
      typeof window.requestAnimationFrame !== 'function'
    ) {
      finish()
      return undefined
    }

    /* Reserve the final width now, so counting does not move neighbouring stats. */
    element.textContent = '0'

    let frame = 0
    let startedAt = 0
    let observer = null

    const tick = (now) => {
      if (!startedAt) startedAt = now
      const elapsed = now - startedAt
      const progress = Math.min(elapsed / duration, 1)
      const eased = 1 - (1 - progress) ** 3
      element.textContent = String(Math.round(eased * target))

      if (progress < 1) {
        frame = window.requestAnimationFrame(tick)
      } else {
        finish()
      }
    }

    observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        frame = window.requestAnimationFrame(tick)
      },
      { threshold: 0 },
    )
    observer.observe(element)

    return () => {
      if (observer) observer.disconnect()
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [target, duration, reducedMotion])

  return (
    <span
      ref={ref}
      className={className}
      style={{ minWidth: `${digits}ch`, display: 'inline-block' }}
      aria-label={String(target)}
      {...rest}
    >
      {target}
    </span>
  )
}
