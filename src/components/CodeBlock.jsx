import { useMemo } from 'react'
import { highlight, languageLabel } from '../lib/highlight.js'
import { useCopyToClipboard } from '../hooks/useCopyToClipboard.js'
import Icon from './Icon.jsx'

/**
 * Code listing in an editor-style container.
 *
 * Two decisions worth explaining:
 *
 * 1. The gutter is a separate column of numbers rather than numbers injected
 *    into each line. Highlighting runs across the whole listing first, so a
 *    token that spans a newline (a block comment, a triple-quoted string) stays
 *    valid HTML instead of being torn in half by a line split.
 * 2. Lines never wrap. The container scrolls on both axes with
 *    `overscroll-behavior: contain`, so a long line scrolls the code block
 *    without stealing the page scroll, while the line numbers stay pinned.
 */
export default function CodeBlock({ code, language = 'python', fileName }) {
  const { copied, failed, copy } = useCopyToClipboard()

  const { html, lineCount } = useMemo(() => {
    const source = (code ?? '').replace(/\s+$/, '')
    return {
      html: highlight(source, language),
      lineCount: source ? source.split('\n').length : 0,
    }
  }, [code, language])

  if (!code) return null

  const lines = Array.from({ length: lineCount }, (_, index) => index + 1)

  return (
    <div className="code">
      <div className="code__head">
        <span className="code__dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>

        <span className="code__file">{fileName || 'snippet'}</span>
        <span className="code__lang">{languageLabel(language)}</span>

        <span className="code__actions">
          <span className="code__count">
            {lineCount} {lineCount === 1 ? 'line' : 'lines'}
          </span>
          <button
            type="button"
            className={`code__copy${copied ? ' is-done' : ''}`}
            onClick={() => copy(code)}
            aria-label={copied ? 'Code copied to clipboard' : 'Copy the complete code to the clipboard'}
          >
            <Icon name={copied ? 'check' : failed ? 'alert' : 'copy'} size={14} />
            {copied ? 'Copied!' : failed ? 'Press Ctrl+C' : 'Copy Code'}
          </button>
        </span>
      </div>

      {/* Scrollable region, keyboard reachable so it can be scrolled without a mouse. */}
      <div
        className="code__body"
        tabIndex={0}
        role="region"
        aria-label={`Source code, ${lineCount} lines. Scrollable.`}
      >
        <div className="code__inner">
          <div className="code__gutter" aria-hidden="true">
            {lines.map((line) => (
              <span className="code__no" key={line}>
                {line}
              </span>
            ))}
          </div>
          <pre className="code__src">
            <code
              /* Prism output from our own grammar files - not user input. */
              dangerouslySetInnerHTML={{ __html: html }}
            />
          </pre>
        </div>
      </div>

      <div className="code__foot">
        <span>Scrolls independently of the page</span>
        {/* Announces the copy result to assistive technology. */}
        <span role="status" aria-live="polite">
          {copied ? 'Code copied to clipboard' : failed ? 'Copy blocked by the browser' : ''}
        </span>
      </div>
    </div>
  )
}
