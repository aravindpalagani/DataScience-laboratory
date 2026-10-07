import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { useContent } from '../../store/ContentContext.jsx'
import { hasErrors } from '../../lib/validation.js'
import { MODULE_FILE_ACCEPT, formatBytes } from '../../lib/moduleFiles.js'
import DatasetFilesField from '../DatasetFilesField.jsx'
import Icon from '../Icon.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import { TextAreaField, TextField } from './fields.jsx'

/**
 * The module management panel.
 *
 * Opened by "+ ADD MODULE" on the home page. It works exactly like the experiment
 * management panel it sits beside: it opens on the LIST of what exists, with Edit
 * and Delete on each row, and creating a module is a separate explicit step from
 * inside that list. Nothing is created by opening the panel.
 *
 * IT CANNOT TOUCH AN EXPERIMENT
 * -----------------------------
 * Every action here goes through saveModule / deleteModule / moveModule, and all
 * three rewrite `site.modules` and nothing else. `deleteModule` does not take an
 * experiment id, does not read `state.experiments`, and there is no code path from
 * this file to one. So "deleting a module must not delete an experiment or a part"
 * is a property of the store, not a promise made by this UI - and the confirmation
 * dialog names only the module, so a reader is never left expecting otherwise.
 */
export default function ModuleManager({ onSaved }) {
  const { modules, saveModule, deleteModule, moveModule, beginModuleDraft } = useContent()

  /*
   * `draft` is null until one is chosen: nothing open by default, and a new module
   * is a blank record that exists only here until Save. `original` is the saved
   * record this draft came from, which is what the dirty check and the unsaved
   * warning compare against.
   */
  const [draft, setDraft] = useState(null)
  const [original, setOriginal] = useState(null)
  const [confirming, setConfirming] = useState(null)
  const [errors, setErrors] = useState({})

  const close = () => {
    setDraft(null)
    setOriginal(null)
    setErrors({})
  }

  const patch = (changes) => setDraft((current) => ({ ...current, ...changes }))

  const openExisting = (module) => {
    setOriginal(module)
    setDraft({ ...module, files: [...module.files] })
    setErrors({})
  }

  const openNew = () => {
    setOriginal(null)
    setDraft(beginModuleDraft())
    setErrors({})
  }

  const changed =
    Boolean(draft) &&
    JSON.stringify(draft) !== JSON.stringify(original ? { ...original, files: [...original.files] } : null)

  const fileCount = useMemo(() => draft?.files?.length ?? 0, [draft])

  const save = () => {
    if (!draft) return

    /* A module needs a name; everything else is genuinely optional. */
    if (!String(draft.name ?? '').trim()) {
      setErrors({ name: 'A module needs a name.' })
      return
    }

    setErrors({})
    saveModule({
      ...draft,
      name: draft.name.trim(),
      description: String(draft.description ?? '').trim(),
    })
    onSaved?.()
    close()
  }

  return (
    <div>
      {/* ------------------------------------------------ the list of what exists */}
      <section className="dev-card" aria-label="Module list">
        <div className="dev-card__head">
          <h3 className="dev-card__title">Modules</h3>
          <span className="badge badge--navy">
            <Icon name="layers" size={12} />
            {modules.length}
          </span>
        </div>

        {modules.length === 0 ? (
          <p className="dev-empty-note">
            No modules yet. Use “+ ADD MODULE” below to create the first one.
          </p>
        ) : (
          <ul className="dev-filelist">
            {modules.map((module, index) => (
              <li className="dev-file" key={module.id}>
                <span className="dev-file__name">
                  <span className="mono">{module.order}</span>
                  {module.name || 'Untitled module'}
                  <span className="dev-hint">
                    {' '}
                    · {module.files.length} {module.files.length === 1 ? 'file' : 'files'}
                  </span>
                </span>

                <span className="dev-file__actions">
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon"
                    onClick={() => moveModule(module.id, -1)}
                    disabled={index === 0}
                    aria-label={`Move ${module.name || 'module'} earlier`}
                    title="Move earlier"
                  >
                    <Icon name="arrowUpRight" size={15} />
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon"
                    onClick={() => moveModule(module.id, 1)}
                    disabled={index === modules.length - 1}
                    aria-label={`Move ${module.name || 'module'} later`}
                    title="Move later"
                  >
                    <Icon name="arrowDown" size={15} />
                  </button>
                  <button type="button" className="btn btn--ghost" onClick={() => openExisting(module)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon"
                    onClick={() =>
                      setConfirming({
                        id: module.id,
                        name: module.name || 'Untitled module',
                        fileCount: module.files.length,
                      })
                    }
                    aria-label={`Delete module ${module.name || 'Untitled module'}`}
                    title="Delete module"
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="dev-card__actions" style={{ justifyContent: 'flex-start' }}>
          <button type="button" className="btn btn--primary" onClick={openNew}>
            <span className="btn__plus" aria-hidden="true">
              <Icon name="plus" size={15} strokeWidth={2.4} />
            </span>
            + ADD MODULE
          </button>
        </div>
      </section>

      {/* ------------------------------------------------- one module's form */}
      {draft && (
        <section className="dev-card" aria-label={original ? 'Edit module' : 'New module'}>
          <div className="dev-card__head">
            <h3 className="dev-card__title">
              {original ? `Edit module — ${original.name || 'Untitled'}` : 'New module'}
            </h3>
            <button type="button" className="btn btn--ghost" onClick={close}>
              Close
            </button>
          </div>

          <div className="dev-grid">
            <TextField
              label="Module name"
              value={draft.name ?? ''}
              onChange={(v) => patch({ name: v })}
              placeholder="Module 1 — Foundations of Data Science"
              hint="Required. Shown as the module's heading."
              error={errors.name}
            />

            <TextField
              label="Module number / order"
              type="number"
              min={1}
              value={draft.order ?? 1}
              onChange={(v) => patch({ order: Number(v) || 0 })}
              hint="Lower numbers appear first. Reordering renumbers the rest."
            />

            <TextAreaField
              label="Module description / overview"
              value={draft.description ?? ''}
              onChange={(v) => patch({ description: v })}
              placeholder="What this module covers, and what a student should be able to do afterwards."
              rows={4}
            />

            {/*
              Module resource files.

              The same FileButton, the same /api/upload endpoint, the same bucket -
              only the folder this list writes to differs. PDF, Excel, Word,
              PowerPoint, CSV, TXT, ZIP and images are all accepted, and the
              original filename is preserved so the download carries the name the
              file actually had.
            */}
            <DatasetFilesField
              label="Module files"
              uploadLabel="Upload a module file"
              files={draft.files ?? []}
              onChange={(files) => patch({ files })}
              folder="moduleFile"
              accept={MODULE_FILE_ACCEPT}
              itemNoun="file"
              emptyHint="No files on this module yet. Upload as many as it needs."
              hint="PDF, Excel, Word, PowerPoint, CSV, TXT, ZIP or an image. The original filename is kept."
            />
          </div>

          {fileCount > 0 && (
            <p className="dev-hint" style={{ marginTop: 'var(--sp-2)' }}>
              {fileCount} {fileCount === 1 ? 'file' : 'files'} on this module ·{' '}
              {formatBytes((draft.files ?? []).reduce((total, file) => total + (file.size ?? 0), 0))}
            </p>
          )}

          <div className="dev-card__actions" style={{ justifyContent: 'flex-start' }}>
            <button
              type="button"
              className="btn btn--primary"
              onClick={save}
              disabled={!changed || hasErrors(errors)}
            >
              <Icon name="check" size={16} />
              {original ? 'Save module' : 'Create module'}
            </button>
            <button type="button" className="btn" onClick={close}>
              Cancel
            </button>

            {original && (
              <Link className="btn btn--ghost" to={`/modules/${original.id}`}>
                <Icon name="arrowRight" size={16} />
                View on the site
              </Link>
            )}
          </div>
        </section>
      )}

      {/*
        Deletion is confirmed, and the message is precise about what goes: the
        module and its files, and nothing else. No experiment, no part, no video is
        named in this dialog, because none is involved.
      */}
      <ConfirmDialog
        open={Boolean(confirming)}
        title="Delete module"
        message={
          confirming
            ? `Delete “${confirming.name}” and its ${confirming.fileCount} file${
                confirming.fileCount === 1 ? '' : 's'
              }? The module disappears from the site. Your experiments, parts and videos are not affected.`
            : ''
        }
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          if (confirming) {
            deleteModule(confirming.id)
            /* A module being deleted must not leave its own form open above it. */
            if (original?.id === confirming.id) close()
          }
          setConfirming(null)
        }}
      />
    </div>
  )
}