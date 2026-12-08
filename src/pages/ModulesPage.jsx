import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'

import { useContent } from '../store/ContentContext.jsx'
import { useCopyToClipboard } from '../hooks/useCopyToClipboard.js'
import { moduleFilePath, modulePath } from '../components/ContextBar.jsx'
import { classifyModuleFile, formatBytes } from '../lib/moduleFiles.js'
import Icon from '../components/Icon.jsx'
import RoutePending from '../components/RoutePending.jsx'
import Stagger from '../components/Stagger.jsx'

/**
 * The Modules page.
 *
 * A first-class top-level destination, reached from the navbar, on its own URL.
 * It is NOT a section of Home and nothing about the home page renders here - one
 * place for modules, one click to reach it.
 *
 * It carries the whole feature:
 *   + ADD MODULE, and the management panel behind it (create / edit / delete with
 *   confirmation / reorder), the module list, and per file: VIEW, DOWNLOAD and
 *   SHARE. The file viewer itself lives on its own page, because a file is a
 *   thing you navigate to rather than something that fits in a card.
 *
 * Uploads go through the existing /api/upload endpoint and the existing
 * lab-assets bucket, and the metadata is the existing site_content document.
 * Nothing here is a second system.
 */
export default function ModulesPage({ subject = null }) {
  const { modules: allModules, requestModulesManager, contentPending, sync, retrySync } = useContent()

  /*
   * One module collection, filtered by subject. The top-level `/modules` route
   * passes no subject and shows the whole library; a subject section passes its
   * record and sees only its own modules.
   */
  const modules = subject
    ? allModules.filter((module) => module.subjectId === subject.id)
    : allModules

  const connectionError = sync?.error ?? null
  const retrying = Boolean(sync?.retrying)

  /*
   * "Copied" state for the Share control. Per-module, so two rows never claim to
   * have copied at once, and keyed by module id so a re-render does not reset it.
   */
  const [shared, setShared] = useState(null)
  const { copy } = useCopyToClipboard({ resetAfter: 2200 })

  /*
   * Share prefers the platform's own share sheet, because on a phone that is what
   * "share" means - it reaches WhatsApp, email and messaging apps, none of which a
   * clipboard can. Where it is unavailable, or the visitor cancels it, the module's
   * address is copied instead so there is always something to paste.
   */
  const share = useCallback(
    async (module) => {
      const url = new URL(modulePath(module.id), window.location.origin).href
      const payload = {
        title: `${module.name} — ${subject ? subject.name : 'MBU Laboratory'}`,
        text: module.description || module.name,
        url,
      }

      if (navigator.share) {
        try {
          await navigator.share(payload)
          return
        } catch (error) {
          /* A cancelled share sheet is a deliberate act, not a failure to report. */
          if (error?.name === 'AbortError') return
        }
      }

      if (await copy(url)) setShared(module.id)
    },
    [copy],
  )

  /*
   * A cold direct load of this URL has the same window as the experiment routes
   * did: the local cache paints first, and an empty cache falls back to the
   * bundled seed, which has no modules at all. Waiting means a real 404 is still a
   * real 404 rather than a race.
   */
  if (contentPending) return <RoutePending label="Loading modules" />

  const fileTotal = modules.reduce((total, module) => total + module.files.length, 0)

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <span className="badge badge--navy">
            <Icon name="layers" size={12} />
            {connectionError && modules.length === 0
              ? 'Library unavailable'
              : subject
                ? `${subject.name} · ${modules.length} ${
                    modules.length === 1 ? 'module' : 'modules'
                  }`
                : `${modules.length} ${modules.length === 1 ? 'module' : 'modules'}`}
          </span>
          <h1 className="page-head__title">Modules</h1>
          <p className="page-head__lead">
            {connectionError
              ? modules.length === 0
                ? 'The module library could not be reached, so no modules can be shown. Nothing has been deleted.'
                : `Showing ${modules.length} saved ${
                    modules.length === 1 ? 'module' : 'modules'
                  } from this browser. The module library could not be refreshed.`
              : modules.length === 0
                ? subject
                  ? `Lecture notes, slides, datasets and worksheets for ${subject.name}, grouped by topic.`
                  : 'Lecture notes, slides, datasets and worksheets, grouped by topic.'
                : `${fileTotal} ${fileTotal === 1 ? 'file' : 'files'} across ${modules.length} ${
                    modules.length === 1 ? 'module' : 'modules'
                  }${subject ? ` in ${subject.name}` : ''}.`}
          </p>
        </div>

        {/*
          The one control on this page that changes anything. It opens the management
          panel, which lists what exists and treats creating a module as a separate
          explicit step - the same contract "+ ADD" has for experiments, so opening
          it can never publish anything.
        */}
        <button
          type="button"
          className="btn btn--primary btn--add-module"
          onClick={() => requestModulesManager(subject?.id)}
        >
          <span className="btn__plus" aria-hidden="true">
            <Icon name="plus" size={15} strokeWidth={2.4} />
          </span>
          + ADD MODULE
        </button>
      </div>

      {/*
        A failed read is a connection state, not an empty library. The alert is
        deliberately separate from the list below it: cached modules stay readable
        and manageable, and they are labelled as a saved copy rather than passed off
        as fresh data. The retry reuses the same fetch the page loaded with.
      */}
      {connectionError && (
        <div className="connection-alert" role="alert">
          <span className="connection-alert__icon" aria-hidden="true">
            <Icon name="alert" size={20} />
          </span>
          <div className="connection-alert__body">
            <h2 className="connection-alert__title">Module library unavailable</h2>
            <p className="connection-alert__text">
              {modules.length === 0
                ? 'The site could not reach the module library, so no modules can be shown. Nothing has been deleted.'
                : `The site could not reach the module library. The ${
                    modules.length === 1 ? 'module' : 'modules'
                  } below ${
                    modules.length === 1 ? 'is a saved copy' : 'are saved copies'
                  } from this browser and may be out of date.`}
            </p>
            <p className="connection-alert__detail">{connectionError}</p>
          </div>
          <button
            type="button"
            className="btn connection-alert__retry"
            onClick={retrySync}
            disabled={retrying}
            aria-label={retrying ? 'Retrying the module library connection' : 'Retry the module library connection'}
          >
            {retrying ? (
              <span className="spinner spinner--ink" aria-hidden="true" />
            ) : (
              <Icon name="refresh" size={15} />
            )}
            {retrying ? 'Retrying…' : 'Retry'}
          </button>
        </div>
      )}

      {modules.length === 0 ? (
        connectionError ? null : (
          /*
           * `.modules__empty`, not `.empty`. They look identical - the CSS composes
           * them - but `.empty` names the experiment catalogue's no-results state and
           * stays unique, so a selector for it cannot match both.
           */
          <div className="modules__empty">
            <span className="empty__icon">
              <Icon name="layers" size={24} />
            </span>
            <h2 className="empty__title">No modules have been added yet</h2>
            <p className="empty__text">
              A module holds lecture notes, slides, datasets and worksheets for one topic. Use
              <strong> + ADD MODULE</strong> to create the first one.
            </p>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => requestModulesManager(subject?.id)}
            >
              <span className="btn__plus" aria-hidden="true">
                <Icon name="plus" size={15} strokeWidth={2.4} />
              </span>
              + ADD MODULE
            </button>
          </div>
        )
      ) : (
        <Stagger className="module-grid">
          {modules.map((module) => (
            <article className="card card--pad module" key={module.id}>
              <div className="card__head">
                <h2 className="card__title">
                  <Link className="module__title-link" to={modulePath(module.id)}>
                    {module.name || 'Untitled module'}
                  </Link>
                </h2>
                <span className="badge badge--navy">
                  <Icon name="layers" size={12} />
                  Module {module.order}
                </span>
              </div>

              {module.description && <p className="rich__p">{module.description}</p>}

              <div className="module__toolbar">
                <span className="module__count">
                  <Icon name="fileText" size={14} />
                  {module.files.length} {module.files.length === 1 ? 'file' : 'files'}
                </span>

                <span className="module__toolbar-actions">
                  {/*
                    Share the module, not an individual file.
                    `aria-live` on the confirmation because it replaces the button's
                    label in place: a screen-reader user who activates Share must be
                    told the link was copied, not left with silence.
                  */}
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => share(module)}
                  >
                    <Icon name={shared === module.id ? 'check' : 'link'} size={15} />
                    <span aria-live="polite">{shared === module.id ? 'Link copied' : 'Share'}</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => requestModulesManager(subject?.id)}
                    aria-label={`Edit ${module.name || 'module'}`}
                  >
                    Edit
                  </button>
                </span>
              </div>

              {module.files.length === 0 ? (
                <p className="dev-hint">
                  No files on this module yet. Use <strong>+ ADD MODULE</strong> and then Edit to
                  attach some.
                </p>
              ) : (
                <ul className="module__files">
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
                          {/*
                            VIEW goes to the file's own page, which picks a viewer the
                            format can actually use. It is offered for every format
                            including the ones that cannot be previewed: that page is
                            where the reason and the download are stated, and hiding it
                            would leave a file listed with no way to inspect it at all.
                          */}
                          <Link
                            className="btn btn--ghost"
                            to={moduleFilePath(module.id, file.path || file.url)}
                          >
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
            </article>
          ))}
        </Stagger>
      )}
    </>
  )
}