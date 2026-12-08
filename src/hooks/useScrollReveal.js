import { useLayoutEffect, useRef } from 'react'

import { usePrefersReducedMotion } from './usePrefersReducedMotion.js'

/*
 * Repeatable, bidirectional scroll reveal.
 *
 * The hook never renders anything and never moves content in the document: it
 * adds one class to elements that are already there, and CSS does the rest. That
 * keeps layout, spacing, markup and React state exactly as they were.
 *
 * Visibility rules:
 *   + No JavaScript, no IntersectionObserver or reduced motion -> no classes are
 *     added, so every element stays visible.
 *   + An element entering while scrolling down starts below its final position.
 *   + An element entering while scrolling up starts above it.
 *   + Leaving the viewport clears the revealed state, so the next entry animates
 *     again.
 *
 * The direction comes from the edge the element left on, not from a scroll
 * listener. The observer therefore stays passive and there is no work on scroll.
 *
 * The default observer has no inset margin: an element is reset only once it is
 * completely outside the viewport, so a partially visible card is never hidden.
 */

const BASE = 'scroll-reveal'
const ABOVE = 'scroll-reveal--above'
const REVEALED = 'is-revealed'

function canObserve() {
  return typeof window !== 'undefined' && typeof IntersectionObserver !== 'undefined'
}

export function useScrollReveal({
  mode = 'children',
  itemSelector = '',
  stagger = 70,
  maxStaggerSteps = 5,
  rootMargin = '0px',
} = {}) {
  const containerRef = useRef(null)
  const reducedMotion = usePrefersReducedMotion()

  useLayoutEffect(() => {
    const container = containerRef.current
    if (!container || reducedMotion || !canObserve()) return undefined

    const tracked = new Set()

    /* Every mutation below is a class change, so it can never re-trigger this. */
    const collect = () => {
      if (mode === 'self') return [container]

      const nodes = itemSelector
        ? Array.from(container.querySelectorAll(itemSelector))
        : Array.from(container.children)

      return nodes.filter((node) => node.nodeType === 1 && !node.hasAttribute('data-no-reveal'))
    }

    const forget = (element) => {
      tracked.delete(element)
      element.classList.remove(BASE, ABOVE, REVEALED)
      element.style.removeProperty('--reveal-delay')
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entering = []

        for (const entry of entries) {
          const element = entry.target

          if (entry.isIntersecting) {
            if (!element.classList.contains(REVEALED)) entering.push(entry)
            continue
          }

          /*
           * Clear the reveal while the element is off-screen. If it left through
           * the top it will come back from above when the visitor scrolls up;
           * otherwise it will come back from below on the way down.
           */
          const outThroughTop = entry.rootBounds
            ? entry.boundingClientRect.bottom <= entry.rootBounds.top
            : entry.boundingClientRect.top < 0

          element.classList.remove(REVEALED)
          element.classList.toggle(ABOVE, outThroughTop)
        }

        if (entering.length === 0) return

        /*
         * Stagger only the elements that entered together, in visual order. A
         * row of three cards gets 0 / 70 / 140ms; a single card gets none. The
         * cap stops long lists from turning into a queue.
         */
        entering.sort(
          (a, b) =>
            a.boundingClientRect.top - b.boundingClientRect.top ||
            a.boundingClientRect.left - b.boundingClientRect.left,
        )

        entering.forEach((entry, index) => {
          const step = Math.min(index, maxStaggerSteps)
          entry.target.style.setProperty('--reveal-delay', `${step * stagger}ms`)
          entry.target.classList.add(REVEALED)
        })
      },
      { rootMargin, threshold: 0 },
    )

    const watch = (element) => {
      if (tracked.has(element)) return
      tracked.add(element)
      element.classList.remove(ABOVE, REVEALED)
      element.classList.add(BASE)
      observer.observe(element)
    }

    const sync = () => {
      const current = new Set(collect())

      for (const element of tracked) {
        if (!current.has(element)) {
          observer.unobserve(element)
          forget(element)
        }
      }

      for (const element of current) watch(element)
    }

    sync()

    /*
     * Filtering, search and content loaded after first paint replace children.
     * Watching childList keeps those new nodes on the same behaviour without
     * polling or re-running React effects.
     */
    let mutations = null
    if (mode !== 'self' && typeof MutationObserver !== 'undefined') {
      mutations = new MutationObserver(sync)
      mutations.observe(container, { childList: true })
    }

    return () => {
      observer.disconnect()
      if (mutations) mutations.disconnect()
      for (const element of tracked) forget(element)
      tracked.clear()
    }
  }, [mode, itemSelector, stagger, maxStaggerSteps, rootMargin, reducedMotion])

  return containerRef
}
