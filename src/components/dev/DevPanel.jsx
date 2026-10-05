import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { useContent } from '../../store/ContentContext.jsx'
import { STORAGE_BUDGET, CONTENT_KEY } from '../../store/contentStore.js'
import { useBodyScrollLock, useFocusTrap } from '../../hooks/useFocusTrap.js'
import ConfirmDialog from './ConfirmDialog.jsx'
import ExperimentEditor from './ExperimentEditor.jsx'
import StudentEditor from './StudentEditor.jsx'
import SiteSettingsEditor from './SiteSettingsEditor.jsx'
import AdminSignIn from './AdminSignIn.jsx'
import Icon from '../Icon.jsx'

const TABS = [
  { id: 'experiments', label: 'Experiments' },
  { id: 'students', label: 'Students' },
  { id: 'site', label: 'Site Text' },
  { id: 'data', label: 'Data' },
]

/**
 * Developer Mode panel.
 *
 * Portalled to <body> for the same reason the ADD drawer is: the route
 * transition animates its transform, and a transformed ancestor would become
 * the containing block for fixed-position children, making the sheet scroll
 * with the page instead of pinning to the viewport.
 *
 * It is only mounted while Developer Mode is on, so nothing of it exists in the
 * normal student experience.
 */
/*
 * `createNew` asks the experiments tab to open a BLANK experiment - the path the
 * public "+ ADD" button takes once Developer Mode is authorised. It is a separate
 * input from `open` on purpose: opening the panel and creating something in it
 * are different decisions, and folding them together would make the panel open a
 * new experiment on every visit.
 *
 * `onCreateNewHandled` reports that the request has been consumed, so it fires
 * once rather than on every re-render. Neither prop touches the top Save or the
 * footer Done button below.
 */
export default function DevPanel({ open, onClose, createNew = false, onCreateNewHandled }) {
  const { devMode, status, clearStatus, resetToDefaults, storage, pinAccepted } = useContent()
  const [tab, setTab] = useState('experiments')
  const [confirmReset, setConfirmReset] = useState(false)
  const sheetRef = useRef(null)

  useFocusTrap(open, sheetRef, onClose)
  useBodyScrollLock(open)

  useEffect(() => {
    if (!open) setTab('experiments')
  }, [open])

  /*
   * The footer Done button is this panel's own "I am finished here" control. It
   * is not a save button: it closes the panel and nothing else.
   *
   * It stays disabled until a TOP Save has succeeded, so the panel cannot be
   * closed over unsaved work. The editor reports that through onSaved, and the
   * flag resets on every reopen so the gate always starts from disabled.
   */
  const [experimentSaved, setExperimentSaved] = useState(false)

  useEffect(() => {
    if (open) setExperimentSaved(false)
  }, [open])

  if (!open || !devMode) return null

  const usageRatio = storage.bytes / STORAGE_BUDGET

  return (
    createPortal(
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
              <Icon name="code" size={12} />
              Developer Mode
            </span>
            <div className="dev-panel__head-text">
              <h2 className="dev-panel__title" id="dev-panel-title">
                Manage laboratory content
              </h2>
              <p className="dev-panel__sub">
                Changes save to Supabase and appear on the site for everyone.
              </p>
            </div>
            <button
              type="button"
              className="btn btn--ghost btn--icon"
              onClick={onClose}
              aria-label="Close the developer panel"
            >
              <Icon name="close" size={18} />
            </button>
          </header>

          <div className="dev-tabs" role="tablist" aria-label="Developer sections">
            {TABS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                role="tab"
                id={`dev-tab-${entry.id}`}
                aria-selected={tab === entry.id}
                aria-controls={`dev-tabpanel-${entry.id}`}
                className={`dev-tab${tab === entry.id ? ' is-active' : ''}`}
                onClick={() => setTab(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>

          <div
            className="dev-panel__body"
            role="tabpanel"
            id={`dev-tabpanel-${tab}`}
            aria-labelledby={`dev-tab-${tab}`}
            tabIndex={0}
          >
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
              Sign-in is only ever rendered inside Developer Mode, and only when
              the PIN has been accepted without a session. A visitor never sees
              it. Pinned to the top of every tab so the developer always knows
              whether saving will be accepted.
            */}
            {pinAccepted && (
              <div style={{ marginBottom: 'var(--sp-4)' }}>
                <AdminSignIn />
              </div>
            )}

            {tab === 'experiments' && (
        <ExperimentEditor
          onSaved={() => setExperimentSaved(true)}
          createNew={createNew}
          onCreateNewHandled={onCreateNewHandled}
        />
      )}
            {tab === 'students' && <StudentEditor />}
            {tab === 'site' && <SiteSettingsEditor />}
            {tab === 'data' && <DataTab onReset={() => setConfirmReset(true)} usageRatio={usageRatio} />}
          </div>

          <footer className="dev-panel__foot">
            <span className="dev-panel__usage">
              {usageRatio > 0.85 ? '⚠ Storage nearly full — ' : 'Storage used: '}
              {storage.readable}
            </span>
            {/*
             * Not a save button. Disabled until the TOP Save has succeeded, so
             * unsaved experiment work cannot be closed over by accident. Once
             * enabled it does exactly what it always did: closes the panel.
             */}
            <button
              type="button"
              className="btn"
              onClick={onClose}
              disabled={!experimentSaved}
              title={
                experimentSaved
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
  )
}

/** Supabase status, migration, export and restore. */
function DataTab({ onReset, usageRatio }) {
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
    <div className="dev-stack">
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

        {!isAdmin && supabaseReady && (
          <div className="dev-status dev-status--warn" role="status">
            <Icon name="info" size={16} />
            <span>
              Not signed in as the administrator. You can browse and edit, but saving is refused by
              the database until you sign in.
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