import { useMemo } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'

import useResolvedModule from '../hooks/useResolvedModule.js'
import { moduleFilePath } from '../components/ContextBar.jsx'
import ModuleFileViewer from '../components/ModuleFileViewer.jsx'
import { classifyModuleFile, formatBytes } from '../lib/moduleFiles.js'
import Icon from '../components/Icon.jsx'
import RoutePending from '../components/RoutePending.jsx'

/**
 * One file inside a module, with the module it belongs to.
 *
 * The page shows both, as the requirement asks: which module this came from, what
 * that module is, and the file itself in the best viewer its format supports.
 *
 * A file is addressed by its stored path, not by its position in the module's list
 * or by its name. A path is the only identifier that survives a rename, a reorder
 * or a re-upload - and unlike an index it does not silently address a different
 * file once the list changes. Files whose bucket path was never recorded fall back
 * to the URL, so an older record still opens.
 *
 * Loading this URL directly works: the module is resolved before anything is
 * decided, exactly as the experiment routes now do.
 */
export default function ModuleFilePage() {
  const { moduleId, filePath } = useParams()
  const { module, pending } = useResolvedModule(moduleId)

  const wanted = decodeURIComponent(filePath ?? '')

  const file = useMemo(() => {
    if (!module) return null
    return module.files.find((entry) => (entry.path || entry.url) === wanted) ?? null
  }, [module, wanted])

  if (pending) return <RoutePending label="Loading this file" />

  /*
   * Two different failures, handled differently on purpose.
   *
   * A module that does not exist is a bad URL and goes to /not-found, as any other
   * bad URL does. A module that exists but holds no file at this path is a stale
   * link - most often a file that has since been removed - so the module itself is
   * shown with a stated reason rather than a page that claims the module is gone.
   */
  if (!module) return <Navigate to="/not-found" replace />

  if (!file) {
    return (
      <>
        <ModuleHeader module={module} />
        <div className="viewer viewer--none">
          <span className="viewer__icon" aria-hidden="true">
            <Icon name="alert" size={26} />
          </span>
          <p className="viewer__reason">
            This file is no longer on {module.name || 'this module'}. It may have been removed or
            replaced.
          </p>
          <Link className="btn btn--primary" to={`/modules/${module.id}`}>
            <Icon name="arrowLeft" size={15} />
            Back to the module
          </Link>
        </div>
      </>
    )
  }

  const info = classifyModuleFile(file)

  return (
    <>
      <ModuleHeader module={module} />

      <section className="card card--pad" style={{ marginTop: 'var(--sp-4)' }}>
        <div className="card__head">
          <h2 className="card__title mono" style={{ fontSize: 'var(--fs-lg)' }}>
            {info.name}
          </h2>
          <span className="badge badge--navy">{info.label}</span>
        </div>

        <div className="name-panel__meta" style={{ marginTop: 'var(--sp-2)' }}>
          {info.size ? <span className="chip">{formatBytes(info.size)}</span> : null}
          {info.extension ? <span className="chip">.{info.extension}</span> : null}
          <span className="chip">
            <Icon name="layers" size={12} />
            {module.name || 'Untitled module'}
          </span>
        </div>

        <div className="viewer__actions">
          <a className="btn" href={file.url} download={file.name || undefined} rel="noopener noreferrer">
            <Icon name="arrowDown" size={15} />
            Download
          </a>
          <a className="btn btn--ghost" href={file.url} target="_blank" rel="noopener noreferrer">
            <Icon name="arrowUpRight" size={15} />
            Open in a new tab
          </a>
          <Link className="btn btn--ghost" to={`/modules/${module.id}`}>
            <Icon name="arrowLeft" size={15} />
            All files in this module
          </Link>
        </div>
      </section>

      <div style={{ marginTop: 'var(--sp-5)' }}>
        <ModuleFileViewer file={file} />
      </div>
    </>
  )
}

/** The module's identity, and the way back. Shown on every state of the page. */
function ModuleHeader({ module }) {
  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <span className="badge badge--navy">
            <Icon name="layers" size={12} />
            Module {module.order}
          </span>
          <h1 className="page-head__title">{module.name || 'Untitled module'}</h1>
          {module.description && <p className="page-head__lead">{module.description}</p>}
        </div>
      </div>

      <nav className="chip-row" aria-label="Breadcrumb" style={{ marginTop: 'var(--sp-4)' }}>
        <Link className="chip" to="/modules">
          <Icon name="arrowLeft" size={14} />
          Modules
        </Link>
        <Link className="chip" to={`/modules/${module.id}`}>
          <Icon name="fileText" size={14} />
          All files
        </Link>
      </nav>
    </>
  )
}