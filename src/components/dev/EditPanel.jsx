import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { useContent } from '../../store/ContentContext.jsx'
import { STORAGE_BUDGET, CONTENT_KEY } from '../../store/contentStore.js'
import { useBodyScrollLock, useFocusTrap } from '../../hooks/useFocusTrap.js'
import ConfirmDialog from './ConfirmDialog.jsx'
import ExperimentEditor from './ExperimentEditor.jsx'
import StudentEditor from './StudentEditor.jsx'
import SiteSettingsEditor from './SiteSettingsEditor.jsx'
import Icon from '../Icon.jsx'

/** What the panel is called, per request. */
const TITLES = {
  experiments: 'Manage experiments',
  'new-experiment': 'New experiment',
  experiment: 'Edit experiment',
  student: 'Edit student',
  site: 'Site settings',
}

/**
 * The editor surface.
 *
 * It is the panel that used to hold four tabs, reused rather than replaced: the
 * portal, the focus trap, the scroll lock, the save-error banner, the storage
 * readout and the Done gate are all still here and all still do exactly what they
 * did. What is gone is the tab strip and the hub idea - the panel opens with the
 * one editor the visitor asked for, because that request now travels with it
 * instead of the panel guessing from a tab.
 *
 * There is nothing between the visitor and the editor. No PIN, no Developer Mode,
 * no sign-in form: a card's menu or "+ ADD" opens the editor, and the editor opens
 * on the record or the blank form that was asked for. Whether a save reaches the
 * shared database is a question the DATABASE answers, and its answer is reported
 * plainly in the banner above - see saveRemoteState, which refuses to send an
 * unauthorised write at all rather than pretending one was stored.
 *
 * Portalled to <body>: the route transition animates its transform, and a
 * transformed ancestor would become the containing block for fixed-position
 * children, making the sheet scroll with the page instead of pinning to the
 * viewport.
 *
 * The administrative tools that had no obvious home - export, restore, migrate -
 * are reached from the site settings request, so nothing was dropped.
 */
export default function EditPanel({ open, onClose }) {
  const {
    status,
    clearStatus,
    editRequest,
    resetToDefaults,
    storage,
  } = useContent()

  const [confirmReset, setConfirmReset] = useState(false)
  const sheetRef = useRef(null)

  useFocusTrap(open, sheetRef, onClose)
  useBodyScrollLock(open)

  /*
   * The footer's Done button is this panel's own "I am finished here" control. It
   * is not a save button: it closes the panel and nothing else.
   *
   * It stays disabled until a TOP Save has succeeded, so the panel cannot be closed
   * over unsaved work. Every editor reports that through onSaved, and the flag
   * resets on every reopen so the gate always starts from disabled.
   *
   * All three editors report it, not just the experiment one. With the tab strip
   * gone the panel can only ever hold a single editor, so an editor that never
   * reported would leave Done permanently disabled and the panel unclosable by
   * that button - a dead end the old tabbed layout simply hid.
   */
  const [editorSaved, setEditorSaved] = useState(false)

  useEffect(() => {
    if (open) setEditorSaved(false)
  }, [open])

  const markSaved = () => setEditorSaved(true)

  if (!open) return null

  const kind = editRequest?.kind ?? 'experiment'
  const usageRatio = storage.bytes / STORAGE_BUDGET

  return createPortal(
    <div className="dev-panel dev-panel--wide">
      <div className="dev-panel__scrim" onClick={onClose} aria-hidden="true" />

      <div
        ref={sheetRef}
        className="dev-panel__sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dev-panel-title"
      >
        <header className="dev-panel__head">
          <span
            className="badge badge--red"
            style={{ background: 'var(--mbu-red-050)', borderColor: 'var(--mbu-red-100)' }}
          >
            <Icon name="fileText" size={12} />
            Editing
          </span>
          <div className="dev-panel__head-text">
            <h2 className="dev-panel__title" id="dev-panel-title">
              {TITLES[kind] || 'Edit'}
            </h2>
            <p className="dev-panel__sub">
              Changes save to Supabase and appear on the site for everyone.
            </p>
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--icon"
            onClick={onClose}
            aria-label="Close the editor"
          >
            <Icon name="close" size={18} />
          </button>
        </header>

        <div className="dev-panel__body">
          {status?.type === 'error' && (
            <div className="dev-status dev-status--error" role="alert" style={{ marginBottom: 'var(--sp-4)' }}>
              <Icon name="alert" size={16} />
              <span>{status.message}</span>
              <button
                type="button"
                className="btn btn--ghost"
                style={{ marginLeft: 'auto' }}
                onClick={clearStatus}
              >
                Dismiss
              </button>
            </div>
          )}

          {/*
           * One editor, three ways in.
           *
           * `experiments` is the management list with nothing open - the list of
           * existing experiments with Edit and Delete on each row.
           * `new-experiment` opens a blank form that creates nothing until Save.
           * `experiment` opens one existing record's form.
           *
           * All three are the same ExperimentEditor, reached through the same
           * request; no second editor was written.
           */}
          {(kind === 'experiments' || kind === 'new-experiment' || kind === 'experiment') && (
            <ExperimentEditor
              onSaved={markSaved}
              createNew={kind === 'new-experiment'}
              editExperimentId={kind === 'new-experiment' ? null : editRequest?.experimentId}
            />
          )}

          {kind === 'student' && <StudentEditor onSaved={markSaved} />}

          {kind === 'site' && (
            <>
              <SiteSettingsEditor onSaved={markSaved} />
              <DataTools onReset={() => setConfirmReset(true)} usageRatio={usageRatio} />
            </>
          )}
        </div>

        <footer className="dev-panel__foot">
          <span className="dev-panel__usage">
            {usageRatio > 0.85 ? '⚠ Storage nearly full — ' : 'Storage used: '}
            {storage.readable}
          </span>
          {/*
            Not a save button. Disabled until a TOP Save has succeeded, so unsaved
            work cannot be closed over by accident. Once enabled it does exactly
            what it always did: closes the panel.
          */}
          <button
            type="button"
            className="btn"
            onClick={onClose}
            disabled={!editorSaved}
            title={
              editorSaved
                ? 'Close the panel'
                : 'Save the experiment with the Save button first'
            }
          >
            <Icon name="check" size={16} />
            Done
          </button>
        </footer>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Restore original content?"
        message="This removes every edit and brings back the experiments and student that ship with the project. Anything you added will be lost."
        confirmLabel="Restore"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          resetToDefaults()
          setConfirmReset(false)
        }}
      />
    </div>,
    document.body,
  )
}

/**
 * The administrative tools, reached from site settings.
 *
 * Export, restore, the one-time local-to-Supabase migration and the storage and
 * connection status all used to sit on a "Data" tab. They are site-wide rather than
 * per-record, so they sit with the site settings rather than on any one card.
 */
function DataTools({ onReset, usageRatio }) {
  const {
    storage,
    experiments,
    students,
    supabaseReady,
    sync,
    isAdmin,
    migrationPending,
    runMigration,
  } = useContent()
  const [exported, setExported] = useState(null)
  const [migrating, setMigrating] = useState(false)

  const exportJson = () => {
    let raw
    try {
      raw = window.localStorage.getItem(CONTENT_KEY)
    } catch {
      raw = null
    }
    if (!raw) {
      setExported({ ok: false, text: 'Nothing has been changed yet, so there is nothing to export.' })
      return
    }

    const blob = new Blob([raw], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'mbu-lab-content.json'
    link.click()
    URL.revokeObjectURL(url)
    setExported({ ok: true, text: 'Downloaded mbu-lab-content.json.' })
  }

  return (
    <div className="dev-stack" style={{ marginTop: 'var(--sp-4)' }}>
      <section className="dev-card">
        <div className="dev-card__head">
          <h3 className="dev-card__title">Where this content is stored</h3>
          <span className={`badge ${supabaseReady ? (sync.error ? 'badge--gold' : 'badge--success') : 'badge--navy'}`}>
            {supabaseReady ? (sync.error ? 'Offline' : 'Supabase') : 'Local only'}
          </span>
        </div>

        {supabaseReady ? (
          <p className="dev-hint" style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-600)' }}>
            Content is stored in Supabase and shared with every visitor. This browser keeps a copy
            under <code className="mono">{CONTENT_KEY}</code> so the page loads instantly and still
            works if the network drops.
            {sync.updatedAt && (
              <>
                {' '}
                Last saved{' '}
                {new Date(sync.updatedAt).toLocaleString(undefined, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
                .
              </>
            )}
          </p>
        ) : (
          <p className="dev-hint" style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-600)' }}>
            Supabase is not configured, so edits are saved to this browser only and will not be
            visible to other visitors. Add <code className="mono">VITE_SUPABASE_URL</code> and{' '}
            <code className="mono">VITE_SUPABASE_ANON_KEY</code> to a <code className="mono">.env</code>{' '}
            file to enable sharing.
          </p>
        )}

        {sync.error && (
          <div className="dev-status dev-status--error" role="alert">
            <Icon name="alert" size={16} />
            <span>
              Supabase could not be reached: {sync.error} The site is showing the cached copy;
              saving is unavailable until the connection returns.
            </span>
          </div>
        )}

        {/*
         * Why saving is or is not available, stated plainly.
         *
         * There is no sign-in control anywhere in this interface, so this is not a
         * prompt and does not invite one - it is a statement of what the database
         * will accept from this browser. It sits with the storage and connection
         * readout above because that is exactly what it is: part of "where this
         * content is stored".
         */}
        {!isAdmin && supabaseReady && (
          <div className="dev-status dev-status--warn" role="status">
            <Icon name="info" size={16} />
            <span>
              This browser is not authorised to write, so saving is refused by the database. You
              can edit anything here; a change stays in this tab until a browser that is authorised
              stores it.
            </span>
          </div>
        )}

        {migrationPending && supabaseReady && (
          <div className="dev-status dev-status--warn" role="status">
            <Icon name="info" size={16} />
            <span>
              This browser holds content saved before Supabase was connected. Migrate it once to
              publish it for everyone.
            </span>
            <button
              type="button"
              className="btn btn--primary"
              disabled={migrating}
              onClick={async () => {
                setMigrating(true)
                await runMigration()
                setMigrating(false)
              }}
            >
              {migrating ? 'Migrating…' : 'Migrate to Supabase'}
            </button>
          </div>
        )}

        <div className="stat-strip" style={{ marginTop: 'var(--sp-3)' }}>
          <div className="stat">
            <span className="stat__value">{experiments.length}</span>
            <span className="stat__label">Experiments</span>
          </div>
          <div className="stat">
            <span className="stat__value">{students.length}</span>
            <span className="stat__label">Students</span>
          </div>
          <div className="stat">
            <span className="stat__value">{storage.readable}</span>
            <span className="stat__label">Local cache</span>
          </div>
        </div>

        {usageRatio > 0.85 && (
          <div className="dev-status dev-status--error" role="alert">
            <Icon name="alert" size={16} />
            <span>
              The local cache is {Math.round(usageRatio * 100)}% full. Images now live in Supabase
              Storage, so this usually resolves itself — “Restore original content” clears it.
            </span>
          </div>
        )}
      </section>

      <section className="dev-card">
        <div className="dev-card__head">
          <h3 className="dev-card__title">Backup and restore</h3>
        </div>

        <p className="dev-hint" style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-600)' }}>
          Export creates a JSON backup of the shared content. Worth doing periodically: the free
          Supabase plan does not include automatic backups.
        </p>

        <div className="dev-card__actions" style={{ justifyContent: 'flex-start' }}>
          <button type="button" className="btn" onClick={exportJson}>
            <Icon name="fileText" size={16} />
            Export content
          </button>
          <button type="button" className="btn btn--ghost" onClick={onReset}>
            <Icon name="trash" size={16} />
            Restore original content
          </button>
        </div>

        {exported && (
          <span className={`dev-hint dev-hint--${exported.ok ? 'ok' : 'warn'}`}>
            {exported.text}
          </span>
        )}
      </section>
    </div>
  )
}