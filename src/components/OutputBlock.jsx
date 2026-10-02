import { useCopyToClipboard } from '../hooks/useCopyToClipboard.js'
import Icon from './Icon.jsx'

/**
 * Console output for a result section.
 *
 * Styled as a terminal rather than a code listing: this is captured text, not
 * source, so it is read top to bottom and copied whole.
 */
export default function OutputBlock({ output, label = 'Result' }) {
  const { copied, failed, copy } = useCopyToClipboard()

  if (!output) return null

  return (
    <div className="output">
      <div className="output__head">
        <span className="output__label">{label}</span>
        <span className="output__badge">
          <Icon name="checkCircle" size={13} />
          Produced
        </span>
        <span className="output__actions">
          <button
            type="button"
            className={`code__copy${copied ? ' is-done' : ''}`}
            onClick={() => copy(output)}
            aria-label={copied ? 'Output copied to clipboard' : 'Copy the output to the clipboard'}
          >
            <Icon name={copied ? 'check' : failed ? 'alert' : 'copy'} size={14} />
            {copied ? 'Copied!' : failed ? 'Press Ctrl+C' : 'Copy'}
          </button>
        </span>
      </div>

      <pre
        className="output__body"
        tabIndex={0}
        role="region"
        aria-label={`${label}, captured console text`}
      >
        {output}
      </pre>
    </div>
  )
}
