import { useRef, useState } from 'react'
import { isRemoteAsset, uploadImage } from '../../lib/assets.js'
import Icon from '../Icon.jsx'

/**
 * Photo picker with preview-before-save.
 *
 * The picked file is downscaled in the browser (lib/imageResize.js) and then
 * uploaded to the Supabase `lab-assets` bucket. Only the resulting public URL is
 * held in the content document, so images never bloat the JSON payload.
 *
 * The preview shown here is the uploaded URL, which is exactly what will be
 * saved. Nothing is written to the content document until the surrounding editor
 * saves.
 */
export default function PhotoPicker({ value, onChange, onRemove, label = 'Photo', folder = 'student' }) {
  const inputRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)

  const handleFile = async (event) => {
    const file = event.target.files?.[0]
    // Reset so re-picking the same file still fires a change event.
    event.target.value = ''
    if (!file) return

    setBusy(true)
    setMessage(null)

    try {
      const result = await uploadImage(file, { folder })

      if (!result.ok) {
        setMessage({ type: 'error', text: result.message })
        return
      }

      onChange(result.url)
      setMessage({
        type: 'ok',
        text: `Uploaded to Supabase (${result.width}×${result.height}, about ${Math.round(result.bytes / 1024)} KB). Save to publish it.`,
      })
    } finally {
      setBusy(false)
    }
  }

  const isRemote = isRemoteAsset(value)
  const isLocalFile = typeof value === 'string' && value.startsWith('/') && !isRemote

  return (
    <div className="dev-field dev-field--full">
      <span className="dev-label">{label}</span>

      <div className="dev-photo">
        <div className="dev-photo__frame">
          {value ? (
            <img src={value} alt="Selected photograph preview" />
          ) : (
            <Icon name="user" size={30} strokeWidth={1.4} />
          )}
        </div>

        <div className="dev-photo__controls">
          <input
            ref={inputRef}
            className="dev-photo__native"
            type="file"
            accept="image/*"
            onChange={handleFile}
            aria-label={`Choose a ${label.toLowerCase()} from this computer`}
          />

          <div className="dev-card__actions">
            <button
              type="button"
              className="btn"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
            >
              <Icon name={value ? 'camera' : 'plus'} size={15} />
              {busy ? 'Uploading…' : value ? 'Replace image' : 'Choose image'}
            </button>

            {value && (
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => {
                  onRemove?.()
                  setMessage(null)
                }}
              >
                <Icon name="close" size={15} />
                Remove
              </button>
            )}
          </div>

          <span className="dev-hint">
            {isRemote
              ? 'Stored in Supabase Storage. Resized in your browser before upload.'
              : isLocalFile
                ? 'Currently using the image bundled with the project.'
                : 'Images are resized in your browser and uploaded to Supabase Storage, so they stay fast and are visible to every visitor.'}
          </span>

          {message && (
            <span className={`dev-hint dev-hint--${message.type === 'ok' ? 'ok' : 'error'}`} role="status">
              {message.text}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}