import { useCallback, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Breadcrumbs from './Breadcrumbs.jsx'
import Icon from './Icon.jsx'
import { getSectionById } from '../data/experiments.js'
import { useContent } from '../store/ContentContext.jsx'

/**
 * Sticky context bar: Back, Home and the breadcrumb trail.
 *
 * The Back button is genuinely disabled when the browser has no history to
 * unwind (a deep link opened directly), and falls back to the parent route
 * instead of leaving the site.
 */
export default function ContextBar() {
  const navigate = useNavigate()
  const location = useLocation()
  const { getExperimentById } = useContent()

  const homeIndex = window.history.state?.idx ?? 0
  const canGoBack = homeIndex > 0

  // Crumbs are derived from the live catalogue, so a renamed or deleted
  // experiment cannot leave a stale trail behind.
  const { crumbs, fallbackTo } = useMemo(
    () => buildCrumbs(location.pathname, getExperimentById),
    [location.pathname, getExperimentById],
  )

  const goBack = useCallback(() => {
    if (canGoBack) navigate(-1)
    else navigate(fallbackTo)
  }, [canGoBack, navigate, fallbackTo])

  const isHome = location.pathname === '/'

  return (
    <div className="context-bar">
      <div className="container context-bar__inner">
        <div className="context-bar__actions">
          <button
            type="button"
            className="btn btn--ghost btn--icon"
            onClick={goBack}
            disabled={isHome}
            aria-label="Go back to the previous page"
            title="Back"
          >
            <Icon name="arrowLeft" size={18} />
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--icon"
            onClick={() => navigate('/')}
            disabled={isHome}
            aria-label="Return to the laboratory dashboard"
            title="Home"
          >
            <Icon name="home" size={18} />
          </button>
        </div>

        <span className="context-bar__divider" aria-hidden="true" />

        <Breadcrumbs items={crumbs} />
      </div>
    </div>
  )
}

/** Derives the trail and the back-fallback from the current URL alone. */
function buildCrumbs(pathname, getExperimentById) {
  const segments = pathname.split('/').filter(Boolean)

  if (segments.length === 0) {
    return { crumbs: [{ label: 'Home' }], fallbackTo: '/' }
  }

  if (segments[0] !== 'experiments') {
    return {
      crumbs: [{ label: 'Home', to: '/' }, { label: 'Page not found' }],
      fallbackTo: '/',
    }
  }

  const experiment = getExperimentById(segments[1])
  if (!experiment) {
    return {
      crumbs: [{ label: 'Home', to: '/' }, { label: 'Experiments', to: '/#experiments' }],
      fallbackTo: '/',
    }
  }

  const crumbs = [
    { label: 'Home', to: '/' },
    { label: 'Experiments', to: '/#experiments', optional: true },
    { label: experiment.displayNumber, to: `/experiments/${experiment.id}/preview`, optional: true },
  ]

  let fallbackTo = `/experiments/${experiment.id}/preview`
  const view = segments[2]

  if (view === 'preview') {
    crumbs.push({ label: 'Preview' })
  } else if (view === 'overview') {
    crumbs.push({ label: 'Preview', to: `/experiments/${experiment.id}/preview`, optional: true })
    crumbs.push({ label: 'Overview' })
    fallbackTo = `/experiments/${experiment.id}/preview`
  } else if (view === 'sections' && segments[3]) {
    const section = getSectionById(experiment, segments[3])
    crumbs.push({
      label: 'Preview',
      to: `/experiments/${experiment.id}/preview`,
      optional: true,
    })
    crumbs.push({
      label: 'Overview',
      to: `/experiments/${experiment.id}/overview`,
      optional: true,
    })
    crumbs.push({ label: section ? `${section.sectionLetter}. ${section.sectionTitle}` : 'Section' })
    fallbackTo = `/experiments/${experiment.id}/overview`
  } else {
    crumbs.push({ label: 'Not found' })
  }

  return { crumbs, fallbackTo }
}

/** Route builders, kept in one place so links can never drift out of sync. */
export const experimentPath = (id) => `/experiments/${id}/preview`
export const overviewPath = (id) => `/experiments/${id}/overview`
export const sectionPath = (id, sectionId) => `/experiments/${id}/sections/${sectionId}`
