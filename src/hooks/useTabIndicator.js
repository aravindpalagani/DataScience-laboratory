import { useLayoutEffect, useRef } from 'react'

/**
 * Positions one moving indicator behind a tab group's active tab.
 *
 * The hook measures, it never decides: whichever button has aria-selected="true"
 * or .is-active is the target. That keeps the existing tab logic, ARIA state and
 * keyboard behaviour in the components that already own them.
 *
 * Measurements run in a layout effect so the indicator is in place before paint,
 * and again on resize or when a label/count changes the width of any tab. Only a
 * single transform and size update is written, and the frame is cancelled on
 * cleanup.
 */
export function useTabIndicator(activeKey) {
  const containerRef = useRef(null)
  const indicatorRef = useRef(null)

  useLayoutEffect(() => {
    const container = containerRef.current
    const indicator = indicatorRef.current
    if (!container || !indicator) return undefined

    let frame = 0
    let observer = null

    const measure = () => {
      frame = 0
      const active =
        container.querySelector('[role="tab"][aria-selected="true"]') ||
        container.querySelector('.is-active')

      if (!active || active === indicator) {
        indicator.style.opacity = '0'
        return
      }

      indicator.style.opacity = '1'
      indicator.style.width = `${active.offsetWidth}px`
      indicator.style.height = `${active.offsetHeight}px`
      indicator.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop}px)`
    }

    const schedule = () => {
      if (frame) return
      frame = window.requestAnimationFrame(measure)
    }

    /* Measure synchronously so the indicator is placed before the first paint. */
    measure()

    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(schedule)
      observer.observe(container)
      Array.from(container.children).forEach((child) => {
        if (child !== indicator) observer.observe(child)
      })
    } else {
      window.addEventListener('resize', schedule)
    }

    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      if (observer) observer.disconnect()
      window.removeEventListener('resize', schedule)
    }
  }, [activeKey])

  return [containerRef, indicatorRef]
}
