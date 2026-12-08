import { useEffect, useState } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'

/**
 * Reports whether the visitor has asked for reduced motion.
 *
 * CSS animations and transitions are already neutralised globally by the
 * reduced-motion block in base.css. This hook exists for the handful of effects
 * that JavaScript drives itself - such as deciding whether a toast can play an
 * exit animation before it is removed - where a stylesheet alone cannot decide.
 *
 * The preference is read synchronously on first render so the first frame is
 * already correct, then kept in sync if the visitor changes it while the page
 * is open.
 */
function readPreference() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia(QUERY).matches
}

export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(readPreference)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined
    }

    const media = window.matchMedia(QUERY)
    const onChange = (event) => setReduced(event.matches)

    setReduced(media.matches)

    /*
     * addEventListener is the current API; addListener is kept for older
     * WebKit builds that the lab machines may still run.
     */
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    }

    media.addListener(onChange)
    return () => media.removeListener(onChange)
  }, [])

  return reduced
}
