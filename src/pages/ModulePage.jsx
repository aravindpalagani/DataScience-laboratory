import { Link, Navigate, useParams } from 'react-router-dom'

import useResolvedModule from '../hooks/useResolvedModule.js'
import { moduleFilePath } from '../components/ContextBar.jsx'
import { classifyModuleFile, formatBytes } from '../lib/moduleFiles.js'
import Icon from '../components/Icon.jsx'
import RoutePending from '../components/RoutePending.jsx'

/**
 * One module, and the files on it.
 *
 * This is the page a file's "Back" returns to, so it carries the module's own
 * information as well as its file list - a student who arrives here from the home
 * page, or who follows a link back from a viewer, sees what the module is either
 * way.
 *
 * Read-only. Editing happens in the management panel, on the same terms as
 * experiments: nothing on a public page can change the record.
 */
export default function ModulePage() {
  const { moduleId } = useParams()
  const { module, pending } = useResolvedModule(moduleId)

  /* Same cold-load guard as the experiment routes. See hooks/useResolvedExperiment.js. */
  if (pending) return <RoutePending label="Loading this module" />
  if (!module) return <Navigate to="/not-found" replace />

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

        <span className="badge badge--red">
          <Icon name="fileText" size={12} />
          {module.files.length} {module.files.length === 1 ? 'file' : 'files'}
        </span>
      </div>

      <nav className="chip-row" aria-label="Breadcrumb" style={{ marginTop: 'var(--sp-4)' }}>
        <Link className="chip" to="/modules">
          <Icon name="arrowLeft" size={14} />
          Back to modules
        </Link>
      </nav>

      <section className="card card--pad" style={{ marginTop: 'var(--sp-5)' }}>
        <div className="card__head">
          <h2 className="card__title">Module files</h2>
          <span className="badge badge--navy">{module.files.length}</span>
        </div>

        {module.files.length === 0 ? (
          <p className="rich__p">No files have been added to this module yet.</p>
        ) : (
          <ul className="module__files module__files--page">
            {module.files.map((file) => {
              const info = classifyModuleFile(file)
              return (
                <li className="module__file" key={file.path || file.url}>
                  <span className="module__file-text">
                    <span className="module__file-name mono">{info.name}</span>
                    <span className="module__file-meta">
                      {info.label}
                      {info.size ? ` · ${formatBytes(info.size)}` : ''}
                      {info.previewable ? '' : ' · not previewable in the browser'}
                    </span>
                  </span>

                  <span className="module__file-actions">
                    <Link className="btn btn--ghost" to={moduleFilePath(module.id, file.path || file.url)}>
                      View
                    </Link>
                    <a
                      className="btn btn--ghost"
                      href={file.url}
                      download={file.name || undefined}
                      rel="noopener noreferrer"
                    >
                      Download
                    </a>
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </>
  )
}