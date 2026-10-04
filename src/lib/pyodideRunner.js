/**
 * Python execution and syntax checking in ONE sandboxed Web Worker.
 *
 * WHY A WORKER AND NOT eval()
 * ------------------------------
 * The brief forbids running visitor code on the server, and rightly so. It is
 * equally wrong to run it on the main thread of this page: that is the page that
 * holds the admin session and the Supabase client.
 *
 * So Python runs in a dedicated Web Worker loaded with Pyodide (CPython compiled
 * to WebAssembly). The worker:
 *
 *   - has no DOM and no access to this app's state, storage or credentials;
 *   - receives only the code string a visitor typed;
 *   - can be terminated outright, so an infinite loop is stopped rather than
 *     hanging the tab;
 *   - never sends anything to the server. Pyodide's runtime is fetched from a
 *     CDN as static assets, and no visitor code is transmitted anywhere.
 *
 * ONE WORKER FOR BOTH run() and compile(). Pyodide is a ~10 MB download, so a
 * second worker for Compile would pay that cost again. Sharing one worker means
 * the runtime is fetched once per page and both operations are instant
 * afterwards.
 *
 * If the runtime cannot be loaded - offline, blocked CDN, unsupported browser -
 * that is reported honestly. Execution is never faked.
 */

const PYODIDE_CDN = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/'

/**
 * Ceiling on work once the runtime is up.
 *
 * This deliberately does NOT cover the first load. Pyodide is roughly 10 MB, so
 * timing out during the download would report a healthy-but-slow runtime as a
 * failure. The timeout starts counting only after `ready`.
 */
const RUN_TIMEOUT_MS = 15000

let worker = null
let runtimeReady = null
let sequence = 0
const pending = new Map()

/** True once Pyodide has finished loading, which gates the run timeout. */
let isReady = false

/** Terminates and forgets the worker, e.g. when the playground unmounts. */
export function disposeRunner() {
  if (worker) worker.terminate()
  worker = null
  runtimeReady = null
  isReady = false
  pending.clear()
}

/** Starts the worker once and loads Pyodide into it. */
function ensureRuntime() {
  if (runtimeReady) return runtimeReady

  runtimeReady = new Promise((resolve, reject) => {
    let instance
    try {
      instance = new Worker(new URL('../workers/pythonRunner.worker.js', import.meta.url), {
        type: 'module',
      })
    } catch {
      reject(new Error('This browser cannot start a sandboxed Python runner.'))
      return
    }

    worker = instance

    worker.addEventListener('message', (event) => {
      const message = event.data
      const entry = pending.get(message.id)

      if (message.type === 'ready') {
        if (message.ok) {
          isReady = true
          resolve(true)
        } else {
          reject(new Error(message.error || 'The Python runtime could not start.'))
        }
        return
      }

      if (!entry) return

      if (message.type === 'result') {
        pending.delete(message.id)
        entry.resolve({ ok: true, output: message.output ?? '', error: null })
      } else if (message.type === 'error') {
        pending.delete(message.id)
        entry.resolve({ ok: false, output: message.output ?? '', error: message.error || null })
      } else if (message.type === 'compile-result') {
        pending.delete(message.id)
        entry.resolve({ ok: message.ok === true, error: message.error ?? null })
      }
    })

    worker.addEventListener('error', (event) => {
      const failure = new Error(
        event.message || 'The sandboxed Python runtime could not be loaded.',
      )
      pending.forEach((entry) => entry.resolve({ ok: false, output: '', error: failure.message }))
      pending.clear()
      runtimeReady = null
      reject(failure)
    })

    worker.postMessage({ type: 'init', cdn: PYODIDE_CDN })
  })

  return runtimeReady
}

/** Waits for the runtime, reporting honestly when it cannot be had. */
async function ready() {
  try {
    return await ensureRuntime()
  } catch (cause) {
    return {
      ok: false,
      error:
        `${cause.message}\n\n` +
        'Python runs in a sandboxed worker that downloads its runtime from a CDN. ' +
        'Execution is unavailable without it, and nothing has been faked.',
    }
  }
}

/**
 * Runs Python and returns its real stdout/stderr.
 *
 * Resolves - never rejects - with { ok, output, error } so a visitor's runtime
 * error is shown in the output block instead of breaking the page.
 */
export async function runPython(code) {
  const failure = await ready()
  if (!failure || failure.ok === false) {
    return { ok: false, output: '', error: failure?.error ?? 'The Python runtime is unavailable.' }
  }

  const id = ++sequence

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(id)
      // Stop the runaway program rather than letting it spin forever.
      disposeRunner()
      resolve({
        ok: false,
        output: '',
        error: `Execution stopped after ${RUN_TIMEOUT_MS / 1000} seconds. Check for an infinite loop.`,
      })
    }, RUN_TIMEOUT_MS)

    pending.set(id, {
      resolve: (value) => {
        clearTimeout(timer)
        resolve(value)
      },
    })

    worker.postMessage({ type: 'run', id, code })
  })
}

/**
 * Parses Python source without running it.
 *
 * Uses Python's own compile(), so it is a genuine syntax check: a valid program
 * passes and a syntax error reports its real line. A failure is never reported
 * as success.
 *
 * @returns {Promise<{ok: boolean, error: string|null}>}
 */
export async function compilePython(code) {
  const failure = await ready()
  if (!failure || failure.ok === false) {
    return {
      ok: false,
      error:
        failure?.error ??
        'The Python runtime could not be loaded, so the code could not be checked.',
    }
  }

  const id = ++sequence

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(id)
      resolve({ ok: false, error: 'Compilation stopped after 15 seconds.' })
    }, RUN_TIMEOUT_MS)

    pending.set(id, {
      resolve: (value) => {
        clearTimeout(timer)
        resolve(value)
      },
    })

    worker.postMessage({ type: 'compile', id, code })
  })
}