import { removeAssetFile } from '../lib/assets.js'
import FileButton from './FileButton.jsx'
import Icon from './Icon.jsx'

/**
 * A PART's dataset files, in Developer Mode.
 *
 * A part can hold any number of datasets - there is no cap, because a cap would
 * silently drop a file someone believed they had uploaded.
 *
 * This does NOT introduce a second upload system. Adding a file goes through the
 * existing `FileButton`, which is the same control, the same Supabase bucket and
 * the same client used for the experiment-level Experiment File and Dataset File.
 * Only the list around it is new: each file gets a download and a remove, which
 * `FileButton` does not provide.
 *
 * Removing deletes the object from the bucket as well as dropping it from the
 * record, so a removed dataset is not left behind consuming storage. That is why
 * this component is Developer-Mode-only: it is the one place a stored object can
 * be destroyed, and it never renders on a public page.
 */
export default function DatasetFilesField({ label, uploadLabel, files, onChange }) {
  const list = Array.isArray(files) ? files : []

  /** Appends a newly uploaded file. Any number is allowed. */
  const add = (file) => {
    if (!file?.url) return
    onChange([...list, file])
  }

  /** Replaces one file in place, keeping its position in the list. */
  const replace = (index) => (file) => {
    if (!file) {
      onChange(list.filter((_, position) => position !== index))
      return
    }
    onChange(list.map((existing, position) => (position === index ? file : existing)))
  }

  /** Drops one file and deletes its stored object. */
  const remove = async (index) => {
    const target = list[index]
    onChange(list.filter((_, position) => position !== index))

    /*
     * The record is updated first, so a failed delete can never leave a dataset
     * listed that no longer works. `path` is absent for a file that predates the
     * stored-path field, in which case there is nothing to delete from the bucket.
     */
    if (target?.path) await removeAssetFile(target.path)
  }

  return (
    <div className="dev-field dev-field--full">
      <span className="dev-label">{label}</span>

      {list.length === 0 ? (
        <span className="dev-hint">
          No dataset files on this part yet. Upload as many as the part needs.
        </span>
      ) : (
        <ul className="dev-filelist">
          {list.map((file, index) => (
            <li className="dev-file" key={file.path || file.url}>
              <a
                className="dev-file__name mono"
                href={file.url}
                download={file.name || undefined}
                rel="noopener noreferrer"
                title="Download this dataset"
              >
                <Icon name="arrowDown" size={14} />
                {file.name}
              </a>

              {file.size ? <span className="dev-hint">{formatBytes(file.size)}</span> : null}

              <span className="dev-file__actions">
                <button
                  type="button"
                  className="btn btn--ghost btn--icon"
                  aria-label={`Remove dataset ${file.name}`}
                  title={`Remove ${file.name}`}
                  onClick={() => remove(index)}
                >
                  <Icon name="trash" size={15} />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {/*
        The add control. `value` is always null so the button always reads
        "Upload File" and appends rather than replacing: that is what makes the
        count unbounded. Files are added one at a time, so there is no cap on how
        many a part can end up with and no multi-select to get wrong.
      */}
      <FileButton
        label={uploadLabel || `Upload a dataset for ${label}`}
        value={null}
        onChange={add}
        folder="partDataset"
        hint="Any file type. The original filename is kept. Add as many as needed."
      />
    </div>
  )
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}