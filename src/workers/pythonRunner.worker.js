/**
 * The sandboxed Python worker.
 *
 * Runs in its own thread with no DOM and no access to the application's state,
 * credentials or storage. It is told to load Pyodide (CPython compiled to
 * WebAssembly) and then handed one code string at a time.
 *
 * Nothing a visitor types leaves this worker. There is no fetch to the API, no
 * reference to Supabase, and no way to reach the page's own context.
 */

/** Formats a Python error the way a traceback reads, without the worker noise. */
function describeError(error) {
  if (!error) return 'The program failed.'

  // Pyodide raises a PythonError whose message already carries the type, the
  // message and the traceback. Anything else is reported by its own text.
  const text = String(error.message || error)
  return text.replace(/^PythonError:\s*/, '')
}

/**
 * Reduces Pyodide's traceback to the part a student can act on.
 *
 * As raised, every error is preceded by interpreter frames inside Pyodide's own
 * zip ("File "/lib/python312.zip/_pyodide/_base.py", line 523, in eval_code").
 * Those say nothing about the visitor's program and bury the real line, so they
 * are dropped and the visitor's own frames are kept.
 */
function cleanTraceback(text) {
  const lines = String(text).split('\n')

  /* Drop Pyodide's own frames and the caret lines that underline them. */
  const kept = lines.filter(
    (line) => !line.includes('/_pyodide/') && !/^\s*\^+\s*$/.test(line),
  )

  const interesting = kept.filter((line) =>
    /^  File "<(playground|exec)>"/.test(line) ||
    /^[A-Za-z_.]*(Error|Exception|Warning)\b/.test(line.trim()),
  )

  /*
   * Prefer the trimmed view. Fall back to the whole traceback only when nothing
   * survived, so an unexpected shape still reports something real rather than an
   * empty box.
   */
  return interesting.length ? interesting.join('\n') : lines.join('\n')
}

/**
 * Reports a syntax error the way a compiler does: the line, then the message.
 *
 * Pyodide's SyntaxError is noisy and the offending line number can be recovered
 * from the traceback, so the message is rebuilt here rather than shown raw.
 */
function describeSyntaxError(error) {
  const raw = String(error?.message || error || '')
  const lines = raw.split('\n')

  /*
   * The message itself often names the line ("detected at line 1"), which is
   * more useful than the interpreter frame. When it does, that line is the one
   * to report - the frame belongs to Pyodide's own wrapper, not to the visitor's
   * file.
   */
  const message = lines.find((line) => /^[A-Za-z_.]*(Error|Exception)\b/.test(line.trim()))
  const text = message?.trim() ?? lines[lines.length - 1]?.trim() ?? 'Syntax error.'

  const fromMessage = text.match(/\bline (\d+)/)?.[1]
  if (fromMessage) return `Line ${fromMessage}:\n${text}`

  /*
   * Otherwise take the line from a frame that names the playground file. Frames
   * inside Pyodide are ignored, since "line 523" of _base.py is meaningless to
   * a student looking at their own script.
   */
  const frame = lines.find((line) => /^  File "<playground>", line \d+/.test(line))
  const lineNo = frame?.match(/line (\d+)/)?.[1]

  return lineNo ? `Line ${lineNo}:\n${text}` : text
}

let pyodide = null

async function init(cdn) {
  try {
    const { loadPyodide } = await import(/* @vite-ignore */ `${cdn}pyodide.mjs`)
    pyodide = await loadPyodide({ indexURL: cdn })
    self.postMessage({ type: 'ready', ok: true })
  } catch (cause) {
    self.postMessage({
      type: 'ready',
      ok: false,
      error: `The Python runtime could not be downloaded (${describeError(cause)}).`,
    })
  }
}

async function run(id, code) {
  if (!pyodide) {
    self.postMessage({ type: 'error', id, output: '', error: 'The Python runtime is not ready.' })
    return
  }

  let output = ''

  try {
    /*
     * stdout and stderr are captured rather than printed, so the visitor sees
     * the program's real output in the Output block. print() writes to stdout,
     * and a traceback is raised rather than printed, so it is captured below.
     */
    pyodide.setStdout({ batched: (text) => { output += `${text}\n` } })
    pyodide.setStderr({ batched: (text) => { output += `${text}\n` } })

    await pyodide.runPythonAsync(code)

    self.postMessage({ type: 'result', id, output, error: null })
  } catch (cause) {
    self.postMessage({ type: 'error', id, output, error: cleanTraceback(describeError(cause)) })
  } finally {
    // A traceback written to stderr must not leak into the next run.
    try {
      pyodide.setStdout({})
      pyodide.setStderr({})
    } catch {
      /* the runtime is going away anyway */
    }
  }
}

/**
 * Parses without executing.
 *
 * Python's own compile() is the real parser, so a syntax error carries its true
 * line number and message. A failure is reported as a failure - the caller is
 * never told a broken program compiled cleanly.
 */
function compile(id, code) {
  if (!pyodide) {
    self.postMessage({
      type: 'compile-result',
      id,
      ok: false,
      error: 'The Python runtime is not ready.',
    })
    return
  }

  try {
    /*
     * Passing the source to compile() only parses it. It is deliberately not
     * exec'd, so nothing a visitor typed can do anything at this stage.
     */
    pyodide.globals.set('__mbu_source__', code)
    pyodide.runPython(`
compile(__mbu_source__, '<playground>', 'exec')
del __mbu_source__
`)
    self.postMessage({ type: 'compile-result', id, ok: true, error: null })
  } catch (cause) {
    self.postMessage({
      type: 'compile-result',
      id,
      ok: false,
      error: describeSyntaxError(cause),
    })
  }
}

self.addEventListener('message', (event) => {
  const message = event.data

  if (message.type === 'init') init(message.cdn)
  else if (message.type === 'run') run(message.id, message.code)
  else if (message.type === 'compile') compile(message.id, message.code)
})