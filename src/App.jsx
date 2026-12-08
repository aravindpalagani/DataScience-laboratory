import { Suspense, lazy, useEffect, useRef } from 'react'
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'

import ContextBar from './components/ContextBar.jsx'
import EditToolbar from './components/dev/EditToolbar.jsx'
import ScrollProgress from './components/ScrollProgress.jsx'
import ScrollToTop from './components/ScrollToTop.jsx'
import SiteHeader from './components/SiteHeader.jsx'
import { usePointerEffects } from './hooks/usePointerEffects.js'
import { ContentProvider, useContent } from './store/ContentContext.jsx'
import { ToastProvider } from './store/toast.jsx'

import HomePage from './pages/HomePage.jsx'

/*
 * Every view below the dashboard is split out of the initial bundle. The home
 * page is the landing view and stays eager; the rest of the portal is only
 * fetched when a student actually navigates into it.
 */
const ExperimentPreviewPage = lazy(() => import('./pages/ExperimentPreviewPage.jsx'))
const ExperimentOverviewPage = lazy(() => import('./pages/ExperimentOverviewPage.jsx'))
const SectionDetailPage = lazy(() => import('./pages/SectionDetailPage.jsx'))
const ModulePage = lazy(() => import('./pages/ModulePage.jsx'))
const ModuleFilePage = lazy(() => import('./pages/ModuleFilePage.jsx'))
const ModulesPage = lazy(() => import('./pages/ModulesPage.jsx'))
const LegacySubjectSectionPage = lazy(() => import('./pages/LegacySubjectSectionPage.jsx'))
const ProjectsPage = lazy(() => import('./pages/ProjectsPage.jsx'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'))
const SubjectsPage = lazy(() => import('./pages/SubjectsPage.jsx'))
const SubjectDashboardPage = lazy(() => import('./pages/SubjectDashboardPage.jsx'))
const SubjectSectionPage = lazy(() => import('./pages/SubjectSectionPage.jsx'))
const HackathonPage = lazy(() => import('./pages/HackathonPage.jsx'))
const HackathonDetailPage = lazy(() => import('./pages/HackathonDetailPage.jsx'))
const ProjectDetailPage = lazy(() => import('./pages/ProjectDetailPage.jsx'))
const SkillLearnPage = lazy(() => import('./pages/SkillLearnPage.jsx'))
const LearningPathPage = lazy(() => import('./pages/LearningPathPage.jsx'))
const CareersPage = lazy(() => import('./pages/CareersPage.jsx'))
const CareerDetailPage = lazy(() => import('./pages/CareerDetailPage.jsx'))
const DeveloperModePage = lazy(() => import('./pages/DeveloperModePage.jsx'))

export default function App() {
  return (
    /* ToastProvider sits outside ContentProvider so save feedback can be raised
       from inside the store's commit path. */
    <ToastProvider>
      <ContentProvider>
        <Shell />
      </ContentProvider>
    </ToastProvider>
  )
}

function Shell() {
  const location = useLocation()
  const mainRef = useRef(null)

  usePointerEffects()

  /*
   * Ambient hero animations are pure CSS, but a hidden tab should not keep
   * compositing them. Toggling a class on the root avoids React state and any
   * component re-render; the cleanup restores the class if the shell unmounts.
   */
  useEffect(() => {
    const root = document.documentElement
    const sync = () => root.classList.toggle('is-page-hidden', document.hidden)

    sync()
    document.addEventListener('visibilitychange', sync)

    return () => {
      document.removeEventListener('visibilitychange', sync)
      root.classList.remove('is-page-hidden')
    }
  }, [])

  /*
   * Route changes move focus to the main region. Without this, a keyboard or
   * screen-reader user is left wherever the previous page happened to leave
   * them, with no announcement that the content changed.
   */
  useEffect(() => {
    mainRef.current?.focus({ preventScroll: true })
  }, [location.pathname])

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to main content
      </a>

      <ScrollProgress />
      <SiteHeader />
      <ContextBar />
      <ScrollToTop />

      <main className="app__main" id="main" ref={mainRef} tabIndex={-1}>
        <div className="container">
          {/* Keyed on the path so each view replays the entry transition. */}
          <div className="page-enter" key={location.pathname}>
            <Suspense fallback={<RouteSkeleton />}>
              <Routes location={location}>
                <Route path="/" element={<HomePage />} />

                {/*
                  Subject portals. The six sections of each subject are URLs, not
                  tabs hidden in component state, so every section can be linked to
                  and bookmarked.
                */}
                <Route path="/subjects" element={<SubjectsPage />} />
                <Route path="/subjects/:subjectId" element={<SubjectDashboardPage />} />
                <Route path="/subjects/:subjectId/:section" element={<SubjectSectionPage />} />

                <Route path="/hackathon" element={<HackathonPage />} />
                <Route path="/hackathon/:hackathonId" element={<HackathonDetailPage />} />
                <Route path="/hackathons" element={<Navigate to="/hackathon" replace />} />

                <Route path="/projects" element={<ProjectsPage />} />
                <Route path="/projects/:projectId" element={<ProjectDetailPage />} />

                <Route path="/skill-learn" element={<SkillLearnPage />} />
                <Route path="/skill-learn/:pathId" element={<LearningPathPage />} />
                <Route path="/skills" element={<Navigate to="/skill-learn" replace />} />

                <Route path="/careers" element={<CareersPage />} />
                <Route path="/careers/:careerId" element={<CareerDetailPage />} />
                <Route path="/career" element={<Navigate to="/careers" replace />} />

                <Route path="/developer" element={<DeveloperModePage />} />

                <Route
                  path="/experiments/:experimentId/preview"
                  element={<ExperimentPreviewPage />}
                />
                <Route
                  path="/experiments/:experimentId/overview"
                  element={<ExperimentOverviewPage />}
                />
                <Route
                  path="/experiments/:experimentId/sections/:sectionId"
                  element={<SectionDetailPage />}
                />

                {/*
                  Modules: a first-class top-level destination, like Home.

                  Declared before `/modules/:moduleId` deliberately - the list has to
                  be the more specific match only for what actually has an id, so the
                  bare `/modules` page and a single module are distinct routes rather
                  than one swallowing the other. The catch-all must stay last.
                */}
                <Route path="/modules" element={<ModulesPage />} />
                <Route path="/modules/:moduleId" element={<ModulePage />} />
                <Route path="/modules/:moduleId/files/:filePath" element={<ModuleFilePage />} />

                {/*
                  Subject-level destinations. Each is a real route with its own
                  page, so it has a genuine URL and "you are here" state.
                */}
                <Route
                  path="/tools"
                  element={<LegacySubjectSectionPage sectionId="tools" />}
                />
                <Route
                  path="/resources"
                  element={<LegacySubjectSectionPage sectionId="resources" />}
                />
                <Route path="/lab" element={<LegacySubjectSectionPage sectionId="lab" />} />

                {/* Old entry points that have moved into a subject portal. */}
                <Route
                  path="/experiments"
                  element={<ExperimentsIndexRedirect />}
                />
                <Route
                  path="/experiments/:experimentId"
                  element={<ExperimentOverviewRedirect />}
                />

                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </div>
        </div>
      </main>

      {/*
        The editor surface. It renders nothing until something asks for an editor,
        so on the public site it costs one unmounted component and no pixels.
      */}
      <EditToolbar />
    </div>
  )
}

/** Older experiment URLs without a view now land on the overview. */
function ExperimentOverviewRedirect() {
  const { experimentId } = useParams()
  return <Navigate to={`/experiments/${experimentId}/overview`} replace />
}

/**
 * The old experiment index.
 *
 * It forwards to the core subject's catalogue. Which subject is core comes from
 * the data, so this legacy address keeps working if the institution changes it.
 */
function ExperimentsIndexRedirect() {
  const { publishedSubjects } = useContent()
  const core = publishedSubjects.find((subject) => subject.core) || publishedSubjects[0]
  return <Navigate to={core ? `/subjects/${core.id}/experiments` : '/subjects'} replace />
}

/** Shown while a lazily-loaded view is in flight. */
function RouteSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="visually-hidden">Loading this view</span>

      <div className="skeleton" style={{ height: 30, width: '14rem', marginBottom: '1.5rem' }} />
      <div className="skeleton" style={{ height: 18, width: '26rem', marginBottom: '2rem' }} />

      <div style={{ display: 'grid', gap: 'var(--sp-6)', gridTemplateColumns: 'repeat(auto-fit, minmax(18rem, 1fr))' }}>
        <div className="skeleton" style={{ height: 280, borderRadius: 'var(--r-lg)' }} />
        <div className="skeleton" style={{ height: 280, borderRadius: 'var(--r-lg)' }} />
      </div>

      <div className="skeleton" style={{ height: 64, marginTop: 'var(--sp-6)', borderRadius: 'var(--r-lg)' }} />
    </div>
  )
}
