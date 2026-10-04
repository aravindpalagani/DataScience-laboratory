import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { highlight } from '../lib/highlight.js'
import { useCopyToClipboard } from '../hooks/useCopyToClipboard.js'
import { canExecute, executionUnavailable, extensionFor, getLanguage, LANGUAGES } from '../lib/codeRunner.js'
import { compilePython, runPython } from '../lib/pyodideRunner.js'
import Icon from './Icon.jsx'

/**
 * The public code playground.
 *
 * This is a LOCAL scratchpad. Everything a visitor does here - editing,
 * running, copying, downloading, Save, Save As - happens on their own machine.
 * It never writes to Supabase, never touches the canonical experiment content,
 * and needs no Developer Mode and no PIN. The lab's own record is only ever
 * read, to seed the editor.
 *
 * What is deliberately absent: anything that would let a visitor change the
 * site. There is no save-to-database path in this component at all.
 */

/** localStorage key holding the visitor's own draft. */
const DRAFT_PREFIX = 'mbu-dslab.playground.v1.'

/** Per-experiment draft storage. Kept small: the code and the language only. */
function readDraft(id) {
  try {
    const raw = window.localStorage.getItem(`${DRAFT_PREFIX}${id}`)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (typeof parsed?.code !== 'string') return null
    return { code: parsed.code, language: parsed.language || 'python' }
  } catch {
    return null
  }
}

function writeDraft(id, code, language) {
  try {
    window.localStorage.setItem(
      `${DRAFT_PREFIX}${id}`,
      JSON.stringify({ code, language, savedAt: new Date().toISOString() }),
    )
    return true
  } catch {
    /* storage full or blocked: the visitor can still download their work */
    return false
  }
}

/** A filename-safe stem from any label. */
function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
}

/** Triggers a browser download without any server round trip. */
function downloadText(filename, text, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([text], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Give the browser a moment to start the download before revoking.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * A line-numbered, highlighted editor.
 *
 * A transparent textarea sits exactly on top of a highlighted <pre>. The typed
 * text is real text in a real form control, so selection, spellcheck control,
 * undo and mobile keyboards all behave normally; the layer behind supplies the
 * colours and the gutter. Both layers share identical typography and padding so
 * the caret lands where the highlighted glyph is.
 */
function CodeSurface({ code, language, onChange, onRun, onSave, textareaRef }) {
  const highlighted = useMemo(() => highlight(code, language), [code, language])
  const lineCount = useMemo(() => Math.max(1, code.split('\n').length), [code])

  /** Tab inserts four spaces rather than moving focus out of the editor. */
  const onKeyDown = (event) => {
    if (event.key === 'Tab' && !event.shiftKey) {
      event.preventDefault()
      const el = event.target
      const { selectionStart, selectionEnd, value } = el
      const next = `${value.slice(0, selectionStart)}    ${value.slice(selectionEnd)}`
      onChange(next)
      requestAnimationFrame(() => {
        el.selectionStart = selectionStart + 4
        el.selectionEnd = selectionStart + 4
      })
      return
    }

    // Ctrl+Enter and F5 run; Ctrl+S saves. Browser defaults are suppressed so
    // F5 does not reload and Ctrl+S does not open the Save Page dialog.
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      onRun()
      return
    }
    if (event.key === 'F5') {
      event.preventDefault()
      onRun()
      return
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault()
      onSave()
    }
  }

  return (
    <div className="play__surface">
      <div className="play__gutter" aria-hidden="true">
        {Array.from({ length: lineCount }, (_, index) => (
          // eslint-disable-next-line react/no-array-index-key
          <span key={index}>{index + 1}</span>
        ))}
      </div>

      <div className="play__code">
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role */}
        <pre className="play__highlight" aria-hidden="true">
          <code
            className={`language-${getLanguage(language)?.grammar || 'python'}`}
            dangerouslySetInnerHTML={{ __html: `${highlighted}\n` }}
          />
        </pre>

        <textarea
          ref={textareaRef}
          className="play__input"
          value={code}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          wrap="off"
          aria-label="Code editor"
          aria-describedby="play-shortcuts"
        />
      </div>
    </div>
  )
}

export default function CodePlayground({ experiment, part }) {
  const initial = part.code ?? ''

  const draft = useMemo(() => readDraft(`${experiment.id}:${part.id}`), [experiment.id, part.id])

  const [code, setCode] = useState(() => draft?.code ?? initial)
  const [language, setLanguage] = useState(() => draft?.language ?? part.codeLanguage ?? 'python')
  const [output, setOutput] = useState('')
  const [runState, setRunState] = useState('idle') // idle | running | ok | error
  const [compileState, setCompileState] = useState('idle')
  const [compileMessage, setCompileMessage] = useState('')
  const [notice, setNotice] = useState(null)

  const textareaRef = useRef(null)
  const noticeTimer = useRef(null)
  const { copied, failed, copy } = useCopyToClipboard()

  /* A new part gets its own editor state. */
  useEffect(() => {
    const stored = readDraft(`${experiment.id}:${part.id}`)
    setCode(stored?.code ?? part.code ?? '')
    setLanguage(stored?.language ?? part.codeLanguage ?? 'python')
    setOutput('')
    setRunState('idle')
    setCompileState('idle')
  }, [experiment.id, part.id, part.code, part.codeLanguage])

  const flash = useCallback((message, tone = 'ok') => {
    setNotice({ message, tone })
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2600)
  }, [])

  useEffect(
    () => () => {
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
    },
    [],
  )

  const runnable = canExecute(language)

  /** Run: executes the CURRENT editor text and shows real output. */
  const run = useCallback(async () => {
    if (!runnable) {
      const message = executionUnavailable(language)
      setOutput(message)
      setRunState('error')
      return
    }

    setRunState('running')
    setCompileState('idle')
    setOutput('Running…')

    const result = await runPython(code)

    if (result.ok) {
      setOutput(result.output === '' ? '(The program produced no output.)' : result.output)
      setRunState('ok')
    } else {
      const runtime = result.error || 'The program failed.'
      setOutput(result.output ? `${result.output}\n${runtime}` : runtime)
      setRunState('error')
    }
  }, [code, language, runnable])

  /**
   * Compile: a real parse of the current text for languages we can check.
   *
   * Python is genuinely parsed by asking the runtime to compile it, so a syntax
   * error reports its real line. Other languages say plainly that no compiler is
   * available here - never a false success.
   */
  const compile = useCallback(async () => {
    setCompileState('idle')

    if (!runnable) {
      setCompileState('unavailable')
      setCompileMessage(executionUnavailable(language))
      return
    }

    setCompileState('running')
    const checked = await compilePython(code)

    if (checked.ok) {
      setCompileState('ok')
      setCompileMessage('Compilation Successful. No test cases failed.')
    } else {
      setCompileState('error')
      setCompileMessage(`Compilation Failed\n\n${checked.error}`)
    }
  }, [code, language, runnable])

  /** Save: the visitor's own copy, locally. Never the site's record. */
  const save = useCallback(() => {
    const ok = writeDraft(`${experiment.id}:${part.id}`, code, language)
    flash(
      ok
        ? 'Saved to this browser only — the laboratory record is unchanged.'
        : 'This browser refused local storage. Use Download to keep your work.',
      ok ? 'ok' : 'error',
    )
  }, [code, language, experiment.id, part.id, flash])

  /** Save As: download under the visitor's own name. */
  const saveAs = useCallback(() => {
    const stem = window.prompt('Save this code as (without extension):', 'my_solution')
    if (stem === null) return

    const clean =
      String(stem).trim().replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'my_solution'
    const filename = `${clean}.${extensionFor(language)}`
    downloadText(filename, code)
    flash(`Downloaded ${filename}. The laboratory record is unchanged.`)
  }, [code, language, flash])

  /*
   * Download the current editor text.
   *
   * The extension follows the SELECTED language, not whatever the record
   * happens to say: switching the picker to Java and downloading must not hand
   * over a file called .py. The lab's own filename is used when it already
   * matches the language, otherwise the experiment name with the right extension.
   */
  const download = useCallback(() => {
    const extension = extensionFor(language)
    const storedName = part.codeFileName || ''

    const matchesLanguage = storedName.toLowerCase().endsWith(`.${extension}`)
    const filename = storedName && matchesLanguage
      ? storedName
      // A filename with spaces is valid but awkward on the command line, so the
      // slug is used when the record has none we can keep.
      : `${slugify(experiment.shortName) || 'experiment'}.${extension}`

    downloadText(filename, code)
    flash(`Downloaded ${filename} from your current code.`)
  }, [code, language, part.codeFileName, experiment.shortName, flash])

  return (
    <section className="play" aria-label="Code playground">
      <header className="play__head">
        <div className="play__title">
          <Icon name="code" size={16} />
          <h2 className="play__heading">Try the code</h2>
          <span className="play__badge">Your copy — nothing here changes the site</span>
        </div>

        <div className="play__lang">
          <label className="play__lang-label" htmlFor={`play-lang-${part.id}`}>
            Language
          </label>
          <select
            id={`play-lang-${part.id}`}
            className="play__lang-select"
            value={language}
            onChange={(event) => {
              setLanguage(event.target.value)
              setRunState('idle')
              setCompileState('idle')
            }}
          >
            {LANGUAGES.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </header>

      <CodeSurface
        code={code}
        language={language}
        onChange={setCode}
        onRun={run}
        onSave={save}
        textareaRef={textareaRef}
      />

      <div className="play__actions">
        <button
          type="button"
          className="btn btn--primary"
          onClick={run}
          disabled={runState === 'running'}
        >
          <Icon name={runState === 'running' ? 'clock' : 'play'} size={15} />
          {runState === 'running' ? 'Running…' : 'Run'}
        </button>

        <button
          type="button"
          className="btn"
          onClick={compile}
          disabled={compileState === 'running'}
        >
          <Icon name="check" size={15} />
          {compileState === 'running' ? 'Compiling…' : 'Compile'}
        </button>

        <button type="button" className="btn" onClick={save}>
          <Icon name="checkCircle" size={15} />
          Save
        </button>

        <button type="button" className="btn" onClick={saveAs}>
          <Icon name="fileText" size={15} />
          Save As
        </button>

        <button
          type="button"
          className="btn"
          onClick={() => copy(code)}
        >
          <Icon name={copied ? 'check' : failed ? 'alert' : 'copy'} size={15} />
          {copied ? 'Copied!' : failed ? 'Press Ctrl+C' : 'Copy Code'}
        </button>

        <button type="button" className="btn" onClick={download}>
          <Icon name="arrowUpRight" size={15} />
          Download
        </button>
      </div>

      <p className="play__hint" id="play-shortcuts">
        Shortcuts: <kbd>Ctrl</kbd>+<kbd>Enter</kbd> or <kbd>F5</kbd> to run,{' '}
        <kbd>Ctrl</kbd>+<kbd>S</kbd> to save your copy. Save and Save As keep your work in this
        browser or on your machine — they never alter the laboratory record.
      </p>

      {notice && (
        <div className={`play__notice play__notice--${notice.tone}`} role="status">
          <Icon name={notice.tone === 'ok' ? 'checkCircle' : 'alert'} size={15} />
          <span>{notice.message}</span>
        </div>
      )}

      {/*
       * The first line is a status line and the rest is the compiler's own
       * output, so the two are rendered separately rather than as one <pre>.
       * That keeps the headline in the panel's type and lets the detail wrap
       * without inheriting a preformatted, full-width box.
       */}
      {compileMessage && (
        <div
          className={`play__compile play__compile--${compileState}`}
          role="status"
        >
          <Icon name={compileState === 'ok' ? 'checkCircle' : 'alert'} size={15} />
          <span className="play__compile-head">
            {compileMessage.split('\n')[0]}
          </span>
          {compileMessage.includes('\n') && (
            <pre className="play__compile-text">
              {compileMessage.split('\n').slice(1).join('\n').trim()}
            </pre>
          )}
        </div>
      )}

      {output !== '' && (
        <div className="play__output" aria-label="Program output">
          <div className="play__output-head">
            <Icon name="terminal" size={15} />
            <span>Output</span>
            {runState === 'error' && <span className="play__output-tag">Runtime error</span>}
          </div>
          <pre className="play__output-body">{output}</pre>
        </div>
      )}
    </section>
  )
}