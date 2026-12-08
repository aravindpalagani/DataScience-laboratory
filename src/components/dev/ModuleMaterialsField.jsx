import { useEffect, useId, useRef, useState } from 'react'

import { removeAssetFile, uploadAsset } from '../../lib/assets.js'
import {
  DEFAULT_MODULE_MAX_BYTES,
  MODULE_FILE_ACCEPT,
  MODULE_FILE_TYPE_SUMMARY,
  classifyModuleFile,
  extensionOf,
  fetchModuleUploadConfig,
  formatBytes,
  validateModuleFile,
} from '../../lib/moduleFiles.js'
import Icon from '../Icon.jsx'

/**
 * The learning materials on one module.
 *
 * A module is a unit of teaching, so its files are handed over in batches: a
 * lecture PDF, the deck it came from, the worksheet and the example notebook are
 * chosen together. The control therefore accepts any number of files at once, by
 * browsing or by dropping them onto it, and shows each one's own progress rather
 * than a single spinner for the whole batch.
 *
 * It is still the existing upload path, not a second one. Every file goes through
 * `uploadAsset`, which asks `/api/upload` for permission and then sends the bytes
 * to the same `lab-assets` bucket as every other asset. The server chooses the
 * path and enforces the type and size rules; this component repeats the checks
 * first only so a bad file can be named without a request being made.
 *
 * EDITOR-ONLY. Removing a file here removes the object from the bucket as well as
 * from the record, so it is never mounted on a public page.
 */

let nextQueueId = 1

export default function ModuleMaterialsField({ files, onChange, onBusyChange }) {
  const list = Array.isArray(files) ? files : []
  const inputRef = useRef(null)
  const inputId = useId()

  /*
   * The live limit comes from the server that will enforce it. Until it arrives -
   * or if the request fails - the shipped default is used, so the control works
   * on a static preview and on a deployment with no Supabase credentials at all.
   */
  const [config, setConfig] = useState({
    maxBytes: DEFAULT_MODULE_MAX_BYTES,
    extensions: MODULE_FILE_ACCEPT.split(','),
    source: 'default',
  })

  /*
   * The queue holds only work that is not finished: waiting, uploading or
   * failed. A success leaves the queue and appears in the module's file list, so
   * the same file is never shown twice.
   */
  const [queue, setQueue] = useState([])
  const [dragging, setDragging] = useState(false)
  const [added, setAdded] = useState(0)

  const queueRef = useRef([])
  const filesRef = useRef(list)
  const workerRef = useRef(false)
  const aliveRef = useRef(true)

  /*
   * Paths this control uploaded during its current life.
   *
   * Removing one of these is final: it was never in a saved module, so deleting
   * the object cannot break a published record. A file that was already on the
   * module is different - removing it only changes the draft, and the manager
   * deletes it after the save succeeds. Doing it here would destroy the published
   * file even if the visitor pressed Cancel.
   */
  const uploadedHereRef = useRef(new Set())

  useEffect(() => {
    filesRef.current = list
  }, [list])

  /*
   * A batch can outlive the form if the editor closes it mid-upload. The bytes
   * may already be in Storage by then, and the draft they belonged to is gone,
   * so the object is removed rather than being left orphaned with no record that
   * points at it.
   */
  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    fetchModuleUploadConfig({ signal: controller.signal })
      .then((next) => setConfig(next))
      .catch(() => {
        /* An aborted request is the unmount; the default is already in place. */
      })
    return () => controller.abort()
  }, [])

  const publishQueue = () => {
    setQueue([...queueRef.current])
  }

  const patchEntry = (id, changes) => {
    queueRef.current = queueRef.current.map((entry) =>
      entry.id === id ? { ...entry, ...changes } : entry,
    )
    publishQueue()
  }

  const dropEntry = (id) => {
    queueRef.current = queueRef.current.filter((entry) => entry.id !== id)
    publishQueue()
  }

  /**
   * Uploads queued files one at a time.
   *
   * Sequential rather than parallel on purpose: a batch of ten lecture files
   * should not open ten proxy requests and trip the endpoint's rate limit, and a
   * queue makes "3 of 10" a truthful thing to show. The ref lock means a second
   * drop that arrives mid-batch appends to the same queue instead of starting a
   * competing worker.
   */
  const runQueue = async () => {
    if (workerRef.current) return
    workerRef.current = true

    try {
      for (;;) {
        const next = queueRef.current.find((entry) => entry.status === 'waiting')
        if (!next) break

        patchEntry(next.id, { status: 'uploading', error: '' })

        const result = await uploadAsset(next.file, {
          folder: 'moduleFile',
          maxBytes: next.maxBytes,
        })

        if (result.ok) {
          if (!aliveRef.current) {
            if (result.path) await removeAssetFile(result.path)
            continue
          }

          const record = {
            url: result.url,
            name: result.name ?? next.name,
            size: result.size ?? next.size,
            path: result.path,
          }
          if (record.path) uploadedHereRef.current.add(record.path)
          filesRef.current = [...filesRef.current, record]
          onChange(filesRef.current)
          dropEntry(next.id)
          setAdded((count) => count + 1)
        } else {
          patchEntry(next.id, {
            status: 'error',
            error: result.message || 'That file could not be uploaded.',
          })
        }
      }
    } finally {
      workerRef.current = false
    }
  }

  /** Validates a selection and puts every file on the queue, good or bad. */
  const addFiles = (selected) => {
    const incoming = Array.from(selected || [])
    if (!incoming.length) return

    const entries = incoming.map((file) => {
      const verdict = validateModuleFile(file, { maxBytes: config.maxBytes })
      return {
        id: `material-${Date.now().toString(36)}-${nextQueueId++}`,
        file,
        name: file.name || 'file',
        extension: extensionOf(file.name),
        size: file.size,
        maxBytes: config.maxBytes,
        status: verdict.ok ? 'waiting' : 'error',
        error: verdict.ok ? '' : verdict.message,
      }
    })

    queueRef.current = [...queueRef.current, ...entries]
    publishQueue()
    void runQueue()
  }

  const retry = (entry) => {
    patchEntry(entry.id, { status: 'waiting', error: '' })
    void runQueue()
  }

  const remove = async (file) => {
    const remaining = filesRef.current.filter((entry) => entry !== file)
    filesRef.current = remaining
    onChange(remaining)

    /*
     * Only a file uploaded in this edit is deleted now. It has no saved module
     * pointing at it yet, so removing it is the end of its life either way.
     * A previously saved file is left alone: the manager removes its object
     * after Save, and Cancel therefore leaves the published module intact.
     */
    if (file?.path && uploadedHereRef.current.has(file.path)) {
      uploadedHereRef.current.delete(file.path)
      await removeAssetFile(file.path)
    }
  }

  const pick = (event) => {
    addFiles(event.target.files)
    /* The same file may be chosen again after a failed or removed attempt. */
    event.target.value = ''
  }

  const onDrop = (event) => {
    event.preventDefault()
    setDragging(false)
    addFiles(event.dataTransfer?.files)
  }

  const busy = queue.some((entry) => entry.status === 'uploading' || entry.status === 'waiting')
  const failures = queue.filter((entry) => entry.status === 'error').length

  /*
   * Saving while bytes are still moving would store a module that does not yet
   * name the file being uploaded. The manager disables Save until the queue is
   * empty, which is why the busy flag is reported rather than kept local.
   */
  useEffect(() => {
    onBusyChange?.(busy)
  }, [busy, onBusyChange])
  const accept = (config.extensions?.length ? config.extensions : MODULE_FILE_ACCEPT.split(','))
    .map((extension) => (extension.startsWith('.') ? extension : `.${extension}`))
    .join(',')

  return (
    <div className="dev-field dev-field--full">
      <span className="dev-label">Learning materials / upload files</span>

      {/*
        One large target. A <button> rather than a decorated <div>: it is
        focusable and announced as something that does a thing, and drag-and-drop
        is an addition to that rather than the only way in.
      */}
      <button
        type="button"
        className={`module-drop${dragging ? ' is-dragging' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragEnter={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragOver={(event) => {
          event.preventDefault()
          if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
          setDragging(true)
        }}
        onDragLeave={(event) => {
          /* Moving between the button's own children is not leaving it. */
          if (event.currentTarget.contains(event.relatedTarget)) return
          setDragging(false)
        }}
        onDrop={onDrop}
        aria-describedby={`${inputId}-hint`}
        data-testid="module-materials-drop"
      >
        <span className="module-drop__icon" aria-hidden="true">
          <Icon name="arrowUpRight" size={22} />
        </span>
        <span className="module-drop__title">
          {dragging ? 'Drop the files to add them' : 'Drag files here, or browse'}
        </span>
        <span className="module-drop__note">
          Add as many as the module needs. Each file uploads on its own.
        </span>
      </button>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        className="visually-hidden"
        accept={accept}
        multiple
        onChange={pick}
        aria-label="Upload learning materials"
      />

      <span className="dev-hint" id={`${inputId}-hint`}>
        {MODULE_FILE_TYPE_SUMMARY}. Up to {formatBytes(config.maxBytes)} per file.
      </span>

      {(busy || failures > 0) && (
        <ul className="dev-filelist module-queue" aria-live="polite">
          {queue.map((entry) => (
            <li className={`dev-file module-queue__row module-queue__row--${entry.status}`} key={entry.id}>
              <span className="dev-file__name mono">
                <Icon name="fileText" size={14} />
                {entry.name}
              </span>

              <span className="dev-hint">
                {entry.extension ? `.${entry.extension}` : 'file'}
                {entry.size ? ` · ${formatBytes(entry.size)}` : ''}
              </span>

              <span className="module-queue__status">
                {entry.status === 'waiting' && 'Waiting…'}
                {entry.status === 'uploading' && (
                  <>
                    <span className="spinner spinner--ink" aria-hidden="true" />
                    Uploading…
                  </>
                )}
                {entry.status === 'error' && (
                  <span className="dev-hint--error" role="alert">
                    {entry.error}
                  </span>
                )}
              </span>

              <span className="dev-file__actions">
                {entry.status === 'error' && (
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => retry(entry)}
                    aria-label={`Retry ${entry.name}`}
                  >
                    Retry
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn--ghost btn--icon"
                  onClick={() => dropEntry(entry.id)}
                  disabled={entry.status === 'uploading'}
                  aria-label={`Dismiss ${entry.name}`}
                  title="Remove from this upload"
                >
                  <Icon name="close" size={15} />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {added > 0 && !busy && failures === 0 && (
        <span className="dev-hint dev-hint--ok" role="status">
          Uploaded {added} {added === 1 ? 'file' : 'files'} to this module. Save the
          module to keep {added === 1 ? 'it' : 'them'}.
        </span>
      )}

      {list.length > 0 && (
        <ul className="dev-filelist" aria-label="Learning materials on this module">
          {list.map((file) => {
            const info = classifyModuleFile(file)
            return (
              <li className="dev-file" key={file.path || file.url}>
                <a
                  className="dev-file__name mono"
                  href={file.url}
                  download={file.name || undefined}
                  rel="noopener noreferrer"
                  title="Download this file"
                >
                  <Icon name="arrowDown" size={14} />
                  {file.name}
                </a>

                <span className="dev-hint">
                  {info.label}
                  {info.extension ? ` (.${info.extension})` : ''}
                  {file.size ? ` · ${formatBytes(file.size)}` : ''}
                </span>

                <span className="dev-file__actions">
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon"
                    aria-label={`Remove learning material ${file.name}`}
                    title={`Remove ${file.name}`}
                    onClick={() => remove(file)}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
