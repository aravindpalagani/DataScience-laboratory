import Icon from './Icon.jsx'

/**
 * Public download action for the Experiment File and the Dataset File.
 *
 * Read-only by construction. There is no upload, replace or delete path in this
 * component at all - it renders a plain link to the stored object, which is what
 * a visitor needs and nothing more. The controls to change these files live only
 * in the experiment editor.
 *
 * The label uses the filename the administrator actually uploaded, so the
 * download reads as their file rather than a generated name.
 */
export default function FileDownload({ file, label, className = '' }) {
  if (!file?.url) return null

  return (
    <a
      className={`file-dl ${className}`.trim()}
      href={file.url}
      download={file.name || undefined}
      rel="noopener"
    >
      <span className="file-dl__icon" aria-hidden="true">
        <Icon name="arrowDown" size={15} />
      </span>
      <span className="file-dl__text">
        <span className="file-dl__label">{label}</span>
        <span className="file-dl__name mono">{file.name}</span>
      </span>
    </a>
  )
}