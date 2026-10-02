import { useEffect, useRef, useState } from 'react'

/**
 * Reports when an element scrolls near the viewport.
 *
 * Used to defer mounting heavy media (video elements, iframes) until the
 * student is actually likely to see them, which is what keeps the first paint
 * cheap on the catalogue page.
 */
export function useInView({ rootMargin = '240px 0px', once = true } = {}) {
  const ref = useRef(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element) return undefined

    if (typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return undefined
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true)
          if (once) observer.disconnect()
        } else if (!once) {
          setInView(false)
        }
      },
      { rootMargin },
    )

    observer.observe(element)
    return () => observer.disconnect()
  }, [rootMargin, once])

  return [ref, inView]
}
