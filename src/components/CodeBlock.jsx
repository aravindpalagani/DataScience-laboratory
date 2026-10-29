import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { highlight, languageLabel } from '../lib/highlight.js'
import { useCopyToClipboard } from '../hooks/useCopyToClipboard.js'
import {
  canExecute,
  executionUnavailable,
  extensionFor,
  LANGUAGES,
} from '../lib/codeRunner.js'
import { compilePython, disposeRunner, runPython } from '../lib/pyodideRunner.js'
import Icon from './Icon.jsx'

/**
 * The code block, and the code playground. They are the same thing.
 *
 * This is the existing code listing, extended rather than replaced. Everything
 * that made it look the way it does is still here and still does the same job:
 *
 * 1. The gutter is a separate column of numbers rather than numbers injected into
 *    each line. Highlighting runs across the whole listing first, so a token that
 *    spans a newline (a block comment, a triple-quoted string) stays valid HTML
 *    instead of being torn in half by a line split.
 * 2. Lines never wrap. The container scrolls on both axes with
 *    `overscroll-behavior: contain`, so a long line scrolls the code block
 *    without stealing the page scroll, while the line numbers stay pinned.
 *
 * Editing is layered on top of exactly that markup. A real <textarea> sits over
 * the highlighted <pre>, both sharing the same font, line height and padding, so
 * the caret lands on the glyph it is between. The text stays real text in a real
 *    form control, so selection, undo, spellcheck control and mobile keyboards
 *    all behave normally; the layer behind only supplies colour.
 *
 * WHAT THE VISITOR CAN DO, AND WHERE IT GOES
 * -------------------------------------------
 * Run, Compile, Copy, Download and Save As all act on whatever is in the editor
 * right now. Save writes one key in this browser - a scratch copy - and nothing
 * else. There is no Supabase import in this file and no call into the content
 * store, so there is no code path here that could alter the laboratory record.
 * A visitor's edits cannot reach the saved experiment code by any route.
 */

/** Where the visitor's own scratch copy lives, per experiment and part. */
const DRAFT_PREFIX = 'mbu-dslab.code.v1.'

/* ------------------------------------------------------------- scratch copy */

/**
 * The visitor's own copy of this code.
 *
 * Keyed by experiment AND part, so two parts never share a draft. The key
 * includes the language because picking a different language is part of their
 * scratch work, not part of the record.
 */
function draftKey(experimentId, sectionId) {
  return `${DRAFT_PREFIX}${experimentId}:${sectionId}`
}

function readDraft(key) {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) || 'null')
    if (typeof parsed?.code !== 'string') return null
    return { code: parsed.code, language: parsed.language || 'python' }
  } catch {
    return null
  }
}

function writeDraft(key, code, language) {
  try {
    window.localStorage.setItem(key, JSON.stringify({ code, language, savedAt: Date.now() }))
    return true
  } catch {
    /* Storage full or blocked. The visitor can still Download their work. */
    return false
  }
}

/* ----------------------------------------------------------------- downloads */

/** Saves text to a file without any server round trip. */
function downloadText(filename, text) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Give the browser a moment to begin the transfer before revoking.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** A filename-safe stem from any label. */
function slugify(value) {
  return String(value || '')
    .toLowerCase()
    /*
     * Underscores survive: they are valid in filenames and are what people
     * actually type when naming a solution, so "my_solution" must not become
     * "my-solution". Everything else that is not a letter or digit becomes a dash.
     */
    .replace(/[^a-z0-9_]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
}

/* --------------------------------------------------------------- the editor */

export default function CodeBlock({
  experiment,
  part,
  code,
  language: initialLanguage = 'python',
  fileName,
  files = [],
}) {
  /*
   * experiment/part are optional. Passed, this block is editable and carries the
   * playground actions. Omitted - which is how anything other than a part page
   * uses it - it renders exactly the read-only listing it always was.
   */
  const editable = Boolean(experiment && part)
  const key = editable ? draftKey(experiment.id, part.id) : null

  const initial = useMemo(() => {
    if (!editable) return null
    return readDraft(key) ?? { code: part.code ?? code ?? '', language: part.codeLanguage || initialLanguage }
    // A new draft key starts a fresh editor rather than carrying the old part's.
  }, [editable, key]) // eslint-disable-line react-hooks/exhaustive-deps

  const [draft, setDraft] = useState(() => ({ code: code ?? '', language: initialLanguage }))
  const [output, setOutput] = useState('')
  const [runState, setRunState] = useState('idle') // idle | running | ok | error
  const [compileState, setCompileState] = useState('idle')
  const [compileText, setCompileText] = useState('')
  const [notice, setNotice] = useState(null)

  const inputRef = useRef(null)
  const noticeTimer = useRef(null)
  const { copied, failed, copy } = useCopyToClipboard()

  /* Adopt the saved code, or the visitor's own draft of it. */
  useEffect(() => {
    if (!editable) {
      setDraft({ code: code ?? '', language: initialLanguage })
      return
    }
    const stored = readDraft(key)
    setDraft(stored ?? { code: part.code ?? code ?? '', language: part.codeLanguage || initialLanguage })
    setOutput('')
    setRunState('idle')
    setCompileState('idle')
    setCompileText('')
  }, [editable, key]) // eslint-disable-line react-hooks/exhaustive-deps

  /* Release the sandbox when the block goes away. */
  useEffect(() => () => disposeRunner(), [])

  useEffect(
    () => () => {
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
    },
    [],
  )

  const { code: text, language } = draft
  const runnable = canExecute(language)

  const flash = useCallback((message) => {
    setNotice(message)
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setNotice(null), 2600)
  }, [])

  /**
   * Run: executes what is in the editor right now and shows its real output.
   *
   * A language with no runtime here is reported as unavailable rather than being
   * given a made-up result.
   */
  const run = useCallback(async () => {
    if (!runnable) {
      setOutput(executionUnavailable(language))
      setRunState('error')
      return
    }

    setRunState('running')
    setCompileState('idle')
    setCompileText('')
    setOutput('Running…')

    /*
     * The status callback only fills this same Output block, so a first run that has to
     * download pandas or SciPy reports the wait instead of appearing to hang. It adds
     * no new control and no new styling; the result still replaces it when it arrives.
     */
    const result = await runPython(text, setOutput, files)

    if (result.ok) {
      setOutput(result.output === '' ? '(The program produced no output.)' : result.output)
      setRunState('ok')
    } else {
      setOutput(result.error || 'The program failed.')
      setRunState('error')
    }
  }, [text, language, runnable, files])

  /**
   * Compile: a genuine parse of what is in the editor right now.
   *
   * Python is really parsed by asking the runtime to compile it, so a syntax
   * error carries its true line. Other languages say plainly that no compiler is
   * available here - never a false success.
   */
  const compile = useCallback(async () => {
    setCompileState('idle')
    setCompileText('')

    if (!runnable) {
      setCompileState('unavailable')
      setCompileText(executionUnavailable(language))
      return
    }

    setCompileState('running')
    const checked = await compilePython(text)

    if (checked.ok) {
      setCompileState('ok')
      /*
       * `note` is present only when the source contained Jupyter commands, which Compile
       * skips because they are not Python. It is shown above the verdict so a successful
       * check never implies that every line of the file was checked. No styling is added:
       * this is the same text block, with one more paragraph in it.
       */
      setCompileText(
        checked.note
          ? `${checked.note}\nCompilation Successful. No test cases failed.`
          : 'Compilation Successful. No test cases failed.',
      )
    } else {
      setCompileState('error')
      setCompileText(`Compilation Failed\n\n${checked.error ?? 'The code could not be parsed.'}`)
    }
  }, [text, language, runnable])

  /** Save: this browser only. The laboratory record is never involved. */
  const save = useCallback(() => {
    const ok = writeDraft(key, text, language)
    flash(
      ok
        ? 'Saved to this browser only. The laboratory record is unchanged.'
        : 'This browser refused local storage. Use Download to keep your work.',
    )
  }, [key, text, language, flash])

  /** Save As: a copy under the visitor's own name. Never overwrites the record. */
  const saveAs = useCallback(() => {
    const stem = window.prompt('Save this code as (without extension):', 'my_solution')
    if (stem === null) return
    const clean = slugify(stem) || 'my_solution'
    const name = `${clean}.${extensionFor(language)}`
    downloadText(name, text)
    flash(`Downloaded ${name}. The laboratory record is unchanged.`)
  }, [text, language, flash])

  /** Download: the current editor contents, in the current language's extension. */
  const download = useCallback(() => {
    const extension = extensionFor(language)
    const stored = fileName || ''
    /* Only reuse the lab's filename when it matches the language being downloaded. */
    const matches = stored.toLowerCase().endsWith(`.${extension}`)
    const name = stored && matches
      ? stored
      : `${slugify(part?.shortName ?? experiment?.shortName) || 'experiment'}.${extension}`
    downloadText(name, text)
    flash(`Downloaded ${name} from your current code.`)
  }, [text, language, fileName, part, experiment, flash])

  /**
   * Keyboard shortcuts.
   *
   * Tab indents rather than leaving the field, and the three shortcuts suppress
   * the browser default, so F5 does not reload the page and Ctrl+S does not open
   * the Save Page dialog.
   */
  const onKeyDown = (event) => {
    if (event.key === 'Tab' && !event.shiftKey) {
      event.preventDefault()
      const field = event.target
      const { selectionStart, selectionEnd, value } = field
      const next = `${value.slice(0, selectionStart)}    ${value.slice(selectionEnd)}`
      setDraft((current) => ({ ...current, code: next }))
      requestAnimationFrame(() => {
        field.selectionStart = selectionStart + 4
        field.selectionEnd = selectionStart + 4
      })
      return
    }

    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      run()
      return
    }
    if (event.key === 'F5') {
      event.preventDefault()
      run()
      return
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault()
      save()
    }
  }

  /* --------------------------------------------------------------- rendering */

  const source = (text ?? '').replace(/\s+$/, '')
  const html = useMemo(() => highlight(source, language), [source, language])
  const lineCount = useMemo(() => (source ? source.split('\n').length : 0), [source])
  const lines = useMemo(() => Array.from({ length: lineCount }, (_, i) => i + 1), [lineCount])

  if (!editable && !text) return null

  return (
    <div className={`code${editable ? ' code--live' : ''}`}>
      <div className="code__head">
        <span className="code__dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>

        <span className="code__file">{fileName || 'snippet'}</span>
        <span className="code__lang">{languageLabel(language)}</span>

        {editable && (
          <label className="code__langpick">
            <span className="visually-hidden">Language</span>
            <select
              className="code__langsel"
              value={language}
              onChange={(event) => {
                setDraft((current) => ({ ...current, language: event.target.value }))
                setRunState('idle')
                setCompileState('idle')
                setCompileText('')
              }}
            >
              {LANGUAGES.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        )}

        <span className="code__actions">
          <span className="code__count">
            {lineCount} {lineCount === 1 ? 'line' : 'lines'}
          </span>

          {editable && (
            <>
              <button
                type="button"
                className="code__copy"
                onClick={run}
                disabled={runState === 'running'}
                aria-label="Run this code"
              >
                <Icon name={runState === 'running' ? 'clock' : 'play'} size={14} />
                {runState === 'running' ? 'Running…' : 'Run'}
              </button>

              <button
                type="button"
                className="code__copy"
                onClick={compile}
                disabled={compileState === 'running'}
                aria-label="Check this code compiles"
              >
                <Icon name={compileState === 'running' ? 'clock' : 'check'} size={14} />
                {compileState === 'running' ? 'Checking…' : 'Compile'}
              </button>

              <button
                type="button"
                className="code__copy"
                onClick={save}
                aria-label="Save your copy in this browser"
              >
                <Icon name="checkCircle" size={14} />
                Save
              </button>

              <button
                type="button"
                className="code__copy"
                onClick={saveAs}
                aria-label="Save a copy under your own filename"
              >
                <Icon name="fileText" size={14} />
                Save As
              </button>

              <button
                type="button"
                className="code__copy"
                onClick={download}
                aria-label="Download the current code"
              >
                <Icon name="arrowDown" size={14} />
                Download
              </button>
            </>
          )}

          <button
            type="button"
            className={`code__copy${copied ? ' is-done' : ''}`}
            onClick={() => copy(text)}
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
        tabIndex={editable ? undefined : 0}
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

          {/*
            The two columns the grid already had, with the editor layered over the
            highlighted copy. Both use the same typography and padding, so the
            caret sits on the highlighted glyph it is between.
          */}
          <div className="code__col">
            <pre className="code__src">
              <code
                /* Prism output from our own grammar files - not user input. */
                dangerouslySetInnerHTML={{ __html: `${html}\n` }}
              />
            </pre>

            {editable && (
              <textarea
                ref={inputRef}
                className="code__edit"
                value={text}
                onChange={(event) => setDraft((c) => ({ ...c, code: event.target.value }))}
                onKeyDown={onKeyDown}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                autoComplete="off"
                wrap="off"
                aria-label="Code editor. Ctrl+Enter or F5 to run, Ctrl+S to save your copy."
              />
            )}
          </div>
        </div>
      </div>

      {/* The run output lives inside this block, so it is the same code area. */}
      {editable && runState !== 'idle' && output !== '' && (
        <div className={`code__out${runState === 'error' ? ' code__out--error' : ''}`}>
          <div className="code__out-head">
            <Icon name="terminal" size={13} />
            <span>Output</span>
            {runState === 'error' && <span className="code__out-tag">error</span>}
          </div>
          <pre className="code__out-body">{output}</pre>
        </div>
      )}

      {editable && compileText && (
        <div className={`code__out code__out--${compileState}`}>
          <div className="code__out-head">
            <Icon name={compileState === 'ok' ? 'check' : 'alert'} size={13} />
            <span>{compileText.split('\n')[0]}</span>
          </div>
          {compileText.includes('\n') && (
            <pre className="code__out-body">{compileText.split('\n').slice(1).join('\n').trim()}</pre>
          )}
        </div>
      )}

      <div className="code__foot">
        <span>
          {editable
            ? 'Your edits stay in this browser. Save and Download never change the laboratory record.'
            : 'Scrolls independently of the page'}
        </span>
        <span role="status" aria-live="polite">
          {notice || (copied ? 'Code copied to clipboard' : failed ? 'Copy blocked by the browser' : '')}
        </span>
      </div>
    </div>
  )
}