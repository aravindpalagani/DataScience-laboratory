import { Suspense, lazy, useEffect, useRef } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'

import ContextBar from './components/ContextBar.jsx'
import EditToolbar from './components/dev/EditToolbar.jsx'
import ScrollToTop from './components/ScrollToTop.jsx'
import SiteFooter from './components/SiteFooter.jsx'
import SiteHeader from './components/SiteHeader.jsx'
import { ContentProvider } from './store/ContentContext.jsx'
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
const ToolsPage = lazy(() => import('./pages/ToolsPage.jsx'))
const ProjectsPage = lazy(() => import('./pages/ProjectsPage.jsx'))
const ResourcesPage = lazy(() => import('./pages/ResourcesPage.jsx'))
const LabPage = lazy(() => import('./pages/LabPage.jsx'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'))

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
                <Route path="/tools" element={<ToolsPage />} />
                <Route path="/projects" element={<ProjectsPage />} />
                <Route path="/resources" element={<ResourcesPage />} />
                <Route path="/lab" element={<LabPage />} />

                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </div>
        </div>
      </main>

      <SiteFooter />

      {/*
        The editor surface. It renders nothing until something asks for an editor,
        so on the public site it costs one unmounted component and no pixels.
      */}
      <EditToolbar />
    </div>
  )
}

/** Shown while a lazily-loaded view is in flight. */
function RouteSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="visually-hidden">Loading the experiment view</span>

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
