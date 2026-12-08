import { useCallback, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Breadcrumbs from './Breadcrumbs.jsx'
import Icon from './Icon.jsx'
import { getSectionById } from '../data/experiments.js'
import { useContent } from '../store/ContentContext.jsx'
import { SUBJECT_SECTIONS } from '../store/platformStore.js'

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
  const {
    getExperimentById,
    getModuleById,
    getSubjectById,
    hackathons,
    showcaseProjects,
    learningPaths,
    careers,
  } = useContent()

  const homeIndex = window.history.state?.idx ?? 0
  const canGoBack = homeIndex > 0

  // Crumbs are derived from the live catalogue, so a renamed or deleted
  // record cannot leave a stale trail behind.
  const { crumbs, fallbackTo } = useMemo(
    () =>
      buildCrumbs(location.pathname, {
        getExperimentById,
        getModuleById,
        getSubjectById,
        hackathons,
        showcaseProjects,
        learningPaths,
        careers,
      }),
    [
      location.pathname,
      getExperimentById,
      getModuleById,
      getSubjectById,
      hackathons,
      showcaseProjects,
      learningPaths,
      careers,
    ],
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
function buildCrumbs(
  pathname,
  {
    getExperimentById,
    getModuleById,
    getSubjectById,
    hackathons,
    showcaseProjects,
    learningPaths,
    careers,
  },
) {
  const segments = pathname.split('/').filter(Boolean)

  if (segments.length === 0) {
    return { crumbs: [{ label: 'Home' }], fallbackTo: '/' }
  }

  /*
   * Subject routes mirror the nested route table: the directory, a subject
   * dashboard, then one of the six sections. Labels come from the subject
   * record and SUBJECT_SECTIONS, so a new subject or section needs no route
   * branch here.
   */
  if (segments[0] === 'subjects' && segments.length <= 3) {
    const crumbs = [
      { label: 'Home', to: '/' },
      { label: 'Subjects', to: '/subjects' },
    ]

    if (!segments[1]) {
      return { crumbs, fallbackTo: '/' }
    }

    const subject = getSubjectById(segments[1])
    if (!subject) {
      return { crumbs, fallbackTo: '/subjects' }
    }

    crumbs.push({ label: subject.name, to: `/subjects/${subject.id}` })

    if (!segments[2]) {
      return { crumbs, fallbackTo: '/subjects' }
    }

    const section = SUBJECT_SECTIONS.find((entry) => entry.id === segments[2])
    if (section) {
      crumbs.push({ label: section.label })
    }

    return { crumbs, fallbackTo: `/subjects/${subject.id}` }
  }

  /*
   * Modules get their own trail, derived the same way: Home, Modules, the module,
   * and its files. A module that has not resolved yet - still loading, or not
   * there - falls back to the Modules page rather than claiming the page is not
   * found, because the context bar renders before the page has finished deciding.
   *
   * `/modules` is the list page itself, so it is the fallback for everything below
   * it. Modules is a top-level destination, not a section of Home, so nothing here
   * points back at a `/#modules` fragment any more.
   */
  if (segments[0] === 'modules') {
    const module = getModuleById(segments[1])
    const subject = module ? getSubjectById(module.subjectId) : null
    const modulesHome = subject ? `/subjects/${subject.id}/modules` : '/modules'
    const crumbs = subject
      ? [
          { label: 'Home', to: '/' },
          { label: 'Subjects', to: '/subjects' },
          { label: subject.name, to: `/subjects/${subject.id}` },
          { label: 'Modules', to: modulesHome },
        ]
      : [
          { label: 'Home', to: '/' },
          { label: 'Modules', to: '/modules' },
        ]

    if (!module) {
      return { crumbs, fallbackTo: '/modules' }
    }

    crumbs.push({ label: module.name || 'Module', to: `/modules/${module.id}`, optional: true })

    if (segments[2] === 'files' && segments[3]) {
      /* The segment is the encoded stored path, so it is decoded before matching. */
      const wanted = decodeURIComponent(segments[3])
      const file = module.files.find((entry) => (entry.path || entry.url) === wanted)
      crumbs.push({ label: file?.name || 'File' })
      return { crumbs, fallbackTo: `/modules/${module.id}` }
    }

    return { crumbs, fallbackTo: modulesHome }
  }

  /*
   * The remaining navigation destinations each have their own trail. Detail
   * pages take their label from the live record, so a renamed event, project,
   * path or vacancy keeps an accurate trail, and an id that no longer exists
   * falls back to its list page rather than claiming the URL is unknown.
   */
  const destinations = {
    hackathon: { label: 'Hackathon', path: '/hackathon', records: hackathons },
    projects: { label: 'Projects', path: '/projects', records: showcaseProjects },
    'skill-learn': { label: 'Skill Learn', path: '/skill-learn', records: learningPaths },
    careers: { label: 'Careers', path: '/careers', records: careers },
  }

  /* Single-segment redirects, for the moment before Navigate replaces the URL. */
  const destinationAliases = {
    hackathons: 'hackathon',
    skills: 'skill-learn',
    career: 'careers',
  }

  const destinationKey =
    segments.length === 1 ? destinationAliases[segments[0]] || segments[0] : segments[0]
  const destination = destinations[destinationKey]
  if (destination) {
    const crumbs = [
      { label: 'Home', to: '/' },
      { label: destination.label, to: destination.path },
    ]

    if (!segments[1]) {
      return { crumbs, fallbackTo: '/' }
    }

    const record = destination.records.find((entry) => entry.id === segments[1])
    if (record) {
      crumbs.push({ label: record.title })
    }

    return { crumbs, fallbackTo: destination.path }
  }

  /* The remaining top-level destinations that are pages in their own right. */
  const sectionPages = {
    tools: 'Tools',
    resources: 'Resources',
    lab: 'Lab',
    developer: 'Developer Mode',
  }

  if (segments.length === 1 && sectionPages[segments[0]]) {
    return {
      crumbs: [{ label: 'Home', to: '/' }, { label: sectionPages[segments[0]] }],
      fallbackTo: '/',
    }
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

  /*
   * A detail page belongs to its subject. The subject comes from the experiment
   * record itself, so a Cloud Computing experiment never offers a Data Science
   * trail. The route stays `/experiments/:id`; only its links are scoped.
   */
  const subject = experiment.subjectId ? getSubjectById(experiment.subjectId) : null
  const experimentsHome = subject ? `/subjects/${subject.id}/experiments` : '/#experiments'

  const crumbs = [
    { label: 'Home', to: '/' },
    ...(subject
      ? [
          { label: 'Subjects', to: '/subjects' },
          { label: subject.name, to: `/subjects/${subject.id}` },
        ]
      : []),
    { label: 'Experiments', to: experimentsHome, optional: true },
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

/**
 * Module routes.
 *
 * A module is addressed by its own id and never by a position or an index, so a
 * module that is renamed or reordered keeps every link it already had.
 */
export const modulePath = (id) => `/modules/${id}`
/**
 * One file within a module.
 *
 * The file is addressed by its bucket path rather than by its position in the
 * list, because the position changes when a file is added or removed and the
 * position is not stable.
 */
export const moduleFilePath = (moduleId, filePath) =>
  `/modules/${moduleId}/files/${encodeURIComponent(filePath || '')}`
