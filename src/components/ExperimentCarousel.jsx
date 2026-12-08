import { useCallback, useEffect, useRef, useState } from 'react'
import ExperimentCard from './ExperimentCard.jsx'
import Icon from './Icon.jsx'
import { useScrollReveal } from '../hooks/useScrollReveal.js'

/**
 * Horizontal experiment carousel.
 *
 * A lightweight, dependency-free slider built with CSS scroll-snap and a small
 * amount of JavaScript for arrow navigation and keyboard support. No carousel
 * library is installed - the existing React and CSS capabilities are enough.
 *
 * The scrollable element is the track itself. The previous version measured and
 * scrolled the non-scrolling outer wrapper, so the boundaries were always
 * "at both ends" and the arrows were permanently disabled.
 *
 * Behaviour:
 *   - Arrow buttons move by one visible group of cards.
 *   - Touch / trackpad scrolling works natively on the scroll container.
 *   - Click-and-drag is supported on pointer devices.
 *   - Left/right arrow keys move by one group; Home/End jump to the edges.
 *   - Arrows disable at the scroll boundaries.
 *   - prefers-reduced-motion disables smooth scrolling.
 *
 * The section heading and the "+ ADD" control stay on the page that owns the
 * catalogue. This component only renders the slider, so the heading is not
 * duplicated and the page keeps the original single `#experiments` section.
 */
export default function ExperimentCarousel({ experiments, terms = [], isAdded }) {
  const revealRef = useScrollReveal({ mode: 'self' })
  const trackRef = useRef(null)
  const [currentIndex, setCurrentIndex] = useState(1)
  const [canScrollBack, setCanScrollBack] = useState(false)
  const [canScrollForward, setCanScrollForward] = useState(false)

  const updateBounds = useCallback(() => {
    const el = trackRef.current
    if (!el) return

    const { scrollWidth, clientWidth, scrollLeft } = el
    const maxScroll = Math.max(0, scrollWidth - clientWidth)

    setCanScrollBack(scrollLeft > 4)
    setCanScrollForward(scrollLeft < maxScroll - 4)

    const card = el.querySelector('.exp-card')
    const step = card ? card.getBoundingClientRect().width + 16 : 1
    const index = Math.round(scrollLeft / step) + 1
    setCurrentIndex(Math.min(experiments.length, Math.max(1, index)))
  }, [experiments.length])

  /* Recompute once mounted, then whenever the track or the viewport resizes. */
  useEffect(() => {
    const el = trackRef.current
    if (!el) return

    updateBounds()
    window.addEventListener('resize', updateBounds)

    let observer
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateBounds)
      observer.observe(el)
    }

    return () => {
      window.removeEventListener('resize', updateBounds)
      observer?.disconnect()
    }
  }, [updateBounds])

  const onScroll = useCallback(() => {
    updateBounds()
  }, [updateBounds])

  const prefersReducedMotion = useCallback(
    () =>
      typeof matchMedia !== 'undefined' &&
      matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  )

  /* Move by the number of cards that currently fit in the viewport. */
  const scrollByGroup = useCallback(
    (direction) => {
      const el = trackRef.current
      if (!el) return

      const card = el.querySelector('.exp-card')
      const step = card ? card.getBoundingClientRect().width + 16 : el.clientWidth
      const perView = Math.max(1, Math.floor(el.clientWidth / step))

      el.scrollBy({
        left: direction * perView * step,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      })
    },
    [prefersReducedMotion],
  )

  const scrollToEdge = useCallback(
    (edge) => {
      const el = trackRef.current
      if (!el) return
      el.scrollTo({
        left: edge === 'start' ? 0 : el.scrollWidth,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      })
    },
    [prefersReducedMotion],
  )

  /* Keyboard: arrows move one group, Home/End jump to the edges. */
  const onKeyDown = useCallback(
    (event) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        scrollByGroup(-1)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        scrollByGroup(1)
      } else if (event.key === 'Home') {
        event.preventDefault()
        scrollToEdge('start')
      } else if (event.key === 'End') {
        event.preventDefault()
        scrollToEdge('end')
      }
    },
    [scrollByGroup, scrollToEdge],
  )

  /* Click-and-drag scrolling. A drag that starts on a card link stays a click. */
  const isDragging = useRef(false)
  const startX = useRef(0)
  const startScrollLeft = useRef(0)

  const onPointerDown = useCallback((event) => {
    if (event.button !== 0) return
    if (event.target.closest('a, button')) return

    const el = trackRef.current
    if (!el) return

    isDragging.current = true
    startX.current = event.clientX
    startScrollLeft.current = el.scrollLeft
    el.style.cursor = 'grabbing'
  }, [])

  const onPointerMove = useCallback((event) => {
    if (!isDragging.current) return
    const el = trackRef.current
    if (!el) return
    el.scrollLeft = startScrollLeft.current - (event.clientX - startX.current)
  }, [])

  const onPointerUp = useCallback(() => {
    isDragging.current = false
    const el = trackRef.current
    if (el) el.style.cursor = ''
  }, [])

  /* Global listeners let a drag continue when the pointer leaves the track. */
  useEffect(() => {
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }
  }, [onPointerMove, onPointerUp])

  if (experiments.length === 0) return null

  return (
    <div className="exp-carousel" ref={revealRef}>
      <div
        className="exp-carousel__track"
        ref={trackRef}
        onScroll={onScroll}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        tabIndex={0}
        role="region"
        aria-label="Experiment carousel. Use the left and right arrow keys to scroll."
      >
        {experiments.map((experiment) => (
          <ExperimentCard
            key={experiment.id}
            experiment={experiment}
            terms={terms}
            isAdded={isAdded ? isAdded(experiment.id) : false}
          />
        ))}
      </div>

      {/* Previous arrow */}
      <button
        type="button"
        className={`exp-carousel__arrow exp-carousel__arrow--prev ${
          !canScrollBack ? 'exp-carousel__arrow--disabled' : ''
        }`}
        onClick={() => scrollByGroup(-1)}
        disabled={!canScrollBack}
        aria-label={!canScrollBack ? 'At the start' : 'Scroll back'}
        aria-disabled={!canScrollBack}
      >
        <Icon name="chevronLeft" size={20} />
      </button>

      {/* Next arrow */}
      <button
        type="button"
        className={`exp-carousel__arrow exp-carousel__arrow--next ${
          !canScrollForward ? 'exp-carousel__arrow--disabled' : ''
        }`}
        onClick={() => scrollByGroup(1)}
        disabled={!canScrollForward}
        aria-label={!canScrollForward ? 'At the end' : 'Scroll forward'}
        aria-disabled={!canScrollForward}
      >
        <Icon name="chevronRight" size={20} />
      </button>

      {/* Position indicator */}
      <div className="exp-carousel__position" aria-live="polite" aria-atomic="true">
        <span aria-hidden="true">{String(currentIndex).padStart(2, '0')}</span>
        <span aria-hidden="true">/</span>
        <span aria-hidden="true">{String(experiments.length).padStart(2, '0')}</span>
        <span className="visually-hidden">
          Experiment {currentIndex} of {experiments.length}
        </span>
      </div>
    </div>
  )
}
