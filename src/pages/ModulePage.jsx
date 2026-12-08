import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'

import useResolvedModule from '../hooks/useResolvedModule.js'
import { moduleFilePath } from '../components/ContextBar.jsx'
import { classifyModuleFile, formatBytes } from '../lib/moduleFiles.js'
import { useContent } from '../store/ContentContext.jsx'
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
  const { getSubjectById } = useContent()

  const [downloading, setDownloading] = useState(false)
  const [downloadNote, setDownloadNote] = useState(null)

  /* Same cold-load guard as the experiment routes. See hooks/useResolvedExperiment.js. */
  if (pending) return <RoutePending label="Loading this module" />
  if (!module) return <Navigate to="/not-found" replace />

  /*
   * The module's own subject decides where "back to modules" goes. The top-level
   * `/modules` library still works; this only keeps a subject reader inside the
   * subject they were browsing.
   */
  const subject = getSubjectById(module.subjectId)
  const modulesHome = subject ? `/subjects/${subject.id}/modules` : '/modules'

  /**
   * Downloads every file on the module.
   *
   * Each file is fetched and saved through a blob URL rather than by clicking a
   * plain link. A cross-origin `download` attribute is ignored by browsers, so a
   * row of links to the bucket would open PDFs in a tab instead of saving them -
   * fine for one file, not what "download all" promises. The fetch also means a
   * file that is missing is reported instead of leaving the visitor with a tab
   * that failed and no idea which one.
   *
   * Downloads are staggered: browsers treat a burst of saves as abusive and offer
   * to block them, while a short gap keeps each one deliberate. The creation of
   * each blob URL is paired with a revocation timeout so nothing is retained for
   * the life of the page.
   */
  const downloadAll = async () => {
    if (downloading || module.files.length === 0) return
    setDownloading(true)
    setDownloadNote(null)

    const failed = []
    let saved = 0

    for (const file of module.files) {
      try {
        const response = await fetch(file.url, { credentials: 'omit' })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)

        const blob = await response.blob()
        const objectUrl = URL.createObjectURL(blob)
        const anchor = document.createElement('a')
        anchor.href = objectUrl
        anchor.download = file.name || 'module-file'
        anchor.rel = 'noopener'
        document.body.appendChild(anchor)
        anchor.click()
        anchor.remove()
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
        saved += 1
      } catch {
        failed.push(file.name || 'a file')
      }

      if (module.files.length > 1) await new Promise((resolve) => window.setTimeout(resolve, 250))
    }

    setDownloading(false)
    setDownloadNote({ saved, total: module.files.length, failed })
  }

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
        <Link className="chip" to={modulesHome}>
          <Icon name="arrowLeft" size={14} />
          Back to modules
        </Link>
      </nav>

      <section className="card card--pad" style={{ marginTop: 'var(--sp-5)' }}>
        <div className="card__head">
          <h2 className="card__title">Module files</h2>

          <span className="module__toolbar-actions">
            {module.files.length > 0 && (
              <button
                type="button"
                className="btn btn--ghost"
                onClick={downloadAll}
                disabled={downloading}
              >
                <Icon name="arrowDown" size={15} />
                {downloading ? 'Downloading…' : 'Download all'}
              </button>
            )}
            <span className="badge badge--navy">{module.files.length}</span>
          </span>
        </div>

        {downloadNote && (
          <p
            className={`module__download-note${
              downloadNote.failed.length ? ' module__download-note--error' : ''
            }`}
            role="status"
          >
            {downloadNote.failed.length === 0
              ? `Downloaded all ${downloadNote.total} ${
                  downloadNote.total === 1 ? 'file' : 'files'
                }.`
              : `Downloaded ${downloadNote.saved} of ${downloadNote.total} files. Could not fetch ${
                  downloadNote.failed.length === 1
                    ? downloadNote.failed[0]
                    : `${downloadNote.failed.length} files`
                }. Use the individual Download link for ${
                  downloadNote.failed.length === 1 ? 'it' : 'them'
                }.`}
          </p>
        )}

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