import { useRef, useState } from 'react'

import { uploadAsset } from '../lib/assets.js'
import Icon from './Icon.jsx'

/**
 * Upload control for the Experiment File and the Dataset File.
 *
 * This component is DEVELOPER MODE ONLY and is rendered inside the experiment
 * editor. It is never mounted on a public page, so a visitor has no upload
 * control for either file - only the download control below.
 *
 * The uploaded filename is preserved. Nothing is typed by hand: the admin picks
 * a file and the real name is kept, so the public download reads as the file the
 * admin actually chose.
 *
 * Uploads go through lib/assets.js, which uses the existing lab-assets bucket
 * and the same Supabase client as every other asset. No new bucket, no new
 * policy, and nothing server-side that the project did not already use.
 */

/** Suggests an object key from the folder and the file's own name. */
export default function FileButton({
  label,
  value,
  onChange,
  folder,
  accept,
  hint,
}) {
  const inputRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const has = Boolean(value?.url)

  const pick = async (event) => {
    const file = event.target.files?.[0]
    // Allow the same file to be chosen again after a remove.
    event.target.value = ''
    if (!file) return

    setBusy(true)
    setError('')

    const result = await uploadAsset(file, { folder })

    setBusy(false)

    if (result.ok) onChange(result)
    else setError(result.message)
  }

  const remove = () => {
    onChange(null)
    setError('')
  }

  return (
    <div className="dev-field dev-field--full">
      <label className="dev-label">{label}</label>

      <input
        ref={inputRef}
        type="file"
        className="visually-hidden"
        accept={accept}
        onChange={pick}
        aria-label={label}
      />

      {has ? (
        <div className="dev-file">
          <span className="dev-file__name mono">{value.name}</span>
          <span className="dev-hint dev-file__size">{formatBytes(value.size)}</span>

          <span className="dev-file__actions">
            <button
              type="button"
              className="btn btn--ghost btn--icon"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              aria-label={`Replace ${label}`}
              title={`Replace ${label}`}
            >
              <Icon name="arrowUpRight" size={15} />
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--icon"
              onClick={remove}
              disabled={busy}
              aria-label={`Remove ${label}`}
              title={`Remove ${label}`}
            >
              <Icon name="trash" size={15} />
            </button>
          </span>
        </div>
      ) : (
        <button
          type="button"
          className="btn"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
        >
          <Icon name="arrowUpRight" size={15} />
          {busy ? 'Uploading…' : 'Upload File'}
        </button>
      )}

      {hint && !error && <span className="dev-hint">{hint}</span>}
      {error && <span className="dev-hint dev-hint--error">{error}</span>}
    </div>
  )
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}