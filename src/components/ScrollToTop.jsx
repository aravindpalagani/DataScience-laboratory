import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * Restores reading position between views.
 *
 * A new view opens at the top, while an in-page hash link such as
 * `/#experiments` scrolls to its target after the view has rendered. The
 * top offset is not set manually: `scroll-padding-top` in the base stylesheet
 * already accounts for the sticky header and context bar.
 */
export default function ScrollToTop() {
  const { pathname, hash } = useLocation()

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1))
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' })
        return
      }
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }, [pathname, hash])

  return null
}
