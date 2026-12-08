import { useEffect, useRef } from 'react'

import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.js'

/**
 * A 2px reading-progress line under the top edge of the viewport.
 *
 * It is a single fixed element with no layout participation, so the header,
 * spacing and page width are untouched. Scroll and resize only schedule one
 * animation frame; the frame reads the document once and writes one transform.
 * A ResizeObserver keeps the ratio correct when lazy content changes page height.
 *
 * Reduced-motion visitors get no line at all: the indicator is a moving element,
 * and the page is perfectly usable without it.
 */
export default function ScrollProgress() {
  const ref = useRef(null)
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    const element = ref.current
    if (!element) return undefined

    if (reducedMotion) {
      element.style.transform = 'scaleX(0)'
      return undefined
    }

    let frame = 0
    let resizeObserver = null

    const update = () => {
      frame = 0
      const scrollable = document.documentElement.scrollHeight - window.innerHeight
      const progress = scrollable > 0 ? Math.min(Math.max(window.scrollY / scrollable, 0), 1) : 0
      element.style.transform = `scaleX(${progress})`
    }

    const schedule = () => {
      if (frame) return
      frame = window.requestAnimationFrame(update)
    }

    schedule()

    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(schedule)
      resizeObserver.observe(document.body)
    }

    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (resizeObserver) resizeObserver.disconnect()
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [reducedMotion])

  return <div className="scroll-progress" ref={ref} aria-hidden="true" />
}
