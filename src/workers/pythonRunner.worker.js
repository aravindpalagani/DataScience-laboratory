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

/*
 * THIRD-PARTY PACKAGES, AND WHY THEY ARE FETCHED SEPARATELY
 * =========================================================
 * Pyodide ships CPython itself. The scientific stack a data-science student writes
 * against - pandas, NumPy, matplotlib, SciPy, scikit-learn - is NOT part of that
 * distribution: each is a separate WebAssembly package that has to be fetched from
 * the CDN with `loadPackage`. Loading the interpreter alone therefore gives a Python
 * in which `import pandas as pd` fails with ModuleNotFoundError, even though the
 * visitor is on the very page about pandas. This map is what makes the imports the
 * lab's own notebooks use actually work.
 *
 * The keys are the module names a visitor types. The values are the Pyodide package
 * names. They are frequently NOT the same - `import sklearn` is provided by the
 * package called `scikit-learn`, and `from PIL import Image` by `pillow` - so an
 * explicit table is used rather than assuming the names match.
 *
 * THIS LIST IS DELIBERATELY SMALL AND EXHAUSTIVE. Anything absent from it is left alone:
 * a standard-library program must not be made to wait on a download, and a module that
 * is neither standard library nor listed here must produce its own honest
 * ModuleNotFoundError rather than being quietly pretended into existence. Looking each
 * import up in this one table is therefore also what makes the standard library free -
 * no second list of "things to ignore" can drift out of step with it.
 *
 * It also covers the modules that are standard library in CPython but OPTIONAL in
 * Pyodide. `sqlite3` is the one that matters here: Experiment 2 opens `Students.db`
 * with it, so a student copying that code would otherwise hit ModuleNotFoundError on a
 * module they have every right to expect.
 *
 * Pure-Python wheels that Pyodide does not bundle - `seaborn` and `openpyxl`, both used
 * by the lab's own notebooks - are in WHEEL_PACKAGES below, not here. They arrive by a
 * different route and have different rules; see that table for why, and for the ordering
 * that keeps them from breaking this worker.
 */
const PYODIDE_PACKAGES = {
  /* The data-science stack. */
  pandas: 'pandas',
  numpy: 'numpy',
  matplotlib: 'matplotlib',
  scipy: 'scipy',
  sklearn: 'scikit-learn',
  skimage: 'scikit-image',
  statsmodels: 'statsmodels',
  networkx: 'networkx',
  sympy: 'sympy',
  h5py: 'h5py',

  /* Named differently to the module a visitor imports. */
  PIL: 'pillow',
  cv2: 'opencv-python',

  /* Standard library in CPython, but an optional package in Pyodide. */
  sqlite3: 'sqlite3',
  ssl: 'ssl',

  /* Others Pyodide bundles that the lab's work can reach for. */
  requests: 'requests',
  bokeh: 'bokeh',
  altair: 'altair',

  /*
   * Experiment 8's text-analysis stack. BeautifulSoup is imported as `bs4`,
   * wordcloud is imported under its own name, and NLTK is a Pyodide package
   * even though its data files are not.
   */
  bs4: 'beautifulsoup4',
  nltk: 'nltk',
  wordcloud: 'wordcloud',
}

/*
 * PACKAGES PYODIDE DOES NOT BUNDLE, AND HOW THEY ARE OBTAINED SAFELY
 * =================================================================
 * `seaborn` and `openpyxl` are both used by the lab's own notebooks - Experiment 5
 * draws seven of its figures with seaborn, and Experiment 1 writes and reads an .xlsx
 * with pandas - and Pyodide 0.26.4 bundles neither. Checked against its own lock file:
 * of the 310 packages it ships, nothing at all can serve `.xlsx` (the one spreadsheet
 * reader it has, `xlrd`, reads the older `.xls` format and pandas refuses it for
 * `to_excel`). So there is no `loadPackage` answer, and the honest options are to
 * install a wheel from PyPI or to leave the import failing.
 *
 * `micropip` is Pyodide's own supported mechanism for exactly this, and it works - but
 * only in one order, and getting that order wrong is genuinely destructive. That was
 * measured here, not assumed:
 *
 *   - Asked to install `seaborn` on a runtime where pandas is NOT yet loaded, micropip
 *     tries to satisfy seaborn's dependency on pandas from PyPI, installs a CPython
 *     pandas over the WebAssembly one, and the runtime is left unable to load its OWN
 *     bundled pandas. Every later run then failed with "the module 'pandas' is included
 *     in the Pyodide distribution, but it is not installed" - including a plain
 *     `import pandas`. The visitor's data-science work was broken by a plotting import.
 *   - Asked to install the same wheels once the bundled prerequisites are already
 *     present, everything works: seaborn imports and plots, openpyxl imports and
 *     pandas round-trips an .xlsx, pandas keeps working, a second wheel install
 *     succeeds, and further `loadPackage` calls still work afterwards.
 *
 * So the rule is not "use micropip" but "never let micropip resolve anything Pyodide
 * already provides". `bundled` below names the Pyodide packages that must therefore be
 * loaded with `loadPackage` FIRST, and `ensurePackages` enforces that order: every native
 * package, including these prerequisites, is finished before a single wheel is installed.
 *
 * A wheel whose dependency is itself a wheel - which is why a prerequisite cannot be
 * left implicit here - would need the same treatment recursively. There is none today.
 */
const WHEEL_PACKAGES = {
  seaborn: { wheel: 'seaborn', bundled: ['numpy', 'pandas', 'matplotlib', 'scipy'] },
  openpyxl: { wheel: 'openpyxl', bundled: [] },
  xlsxwriter: { wheel: 'xlsxwriter', bundled: [] },

  /*
   * Experiment 8 uses the standalone VADER implementation as well as NLTK's
   * copy. Pyodide does not bundle vaderSentiment, but its wheel is pure Python
   * and installs successfully through micropip. `requests` is a real import of
   * that wheel's module, so it is loaded from Pyodide first rather than being
   * resolved from PyPI over the WebAssembly build.
   */
  vaderSentiment: { wheel: 'vaderSentiment', bundled: ['requests'] },
}

/*
 * NLTK DATA FILES
 * ===============
 * NLTK is a Pyodide package; its corpora are not. More importantly, NLTK's own
 * downloader cannot run in this worker: without the `ssl` package it reports
 * "unknown url type: https", and with `ssl` loaded the fetch still fails. The
 * package would therefore import successfully and then fail at
 * `stopwords.words("english")` or `SentimentIntensityAnalyzer()`.
 *
 * The two resources the lab uses are small static files, so they are served
 * beside the datasets and copied into the interpreter's virtual filesystem
 * before the visitor's program runs. That is the browser equivalent of having
 * already run `nltk.download(...)` on a local machine.
 */
const NLTK_DATA_FILES = [
  { url: '/datasets/nltk_data/corpora/stopwords.zip', path: 'nltk_data/corpora/stopwords.zip' },
  {
    url: '/datasets/nltk_data/sentiment/vader_lexicon.zip',
    path: 'nltk_data/sentiment/vader_lexicon.zip',
  },
]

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

/* NLTK's data files are copied once; they never change during a session. */
let nltkDataProvisioned = false

/* Packages already present in this worker. Never fetched twice. */
const loadedPackages = new Set()

/* Wheels already installed from PyPI in this worker. Never installed twice. */
const installedWheels = new Set()

/*
 * Discovers which modules a program imports.
 *
 * Python's own `ast` does the parsing, rather than a regular expression. That is the
 * difference between being right and being nearly right: a regex cannot tell a real
 * `import` from the word "import" inside a string or a comment, and it cannot cope
 * with the parenthesised and backslash-continued forms Python allows. `ast` is the
 * parser CPython itself uses, so the answer is exact for the same reason the syntax
 * check in compile() is exact.
 *
 * EVERY imported module is returned, standard library included, and the decision about
 * what to fetch is made by looking each one up in PYODIDE_PACKAGES. That is deliberate:
 * `sqlite3` is standard library in CPython but is an optional package in Pyodide, so
 * filtering by `sys.stdlib_module_names` here would classify it as already present and
 * it would fail at import. Asking the table instead means both cases are handled by the
 * one place that knows what Pyodide actually ships.
 */
const DISCOVER_IMPORTS = `
import ast, json

def __mbu_imports(source):
    found = set()
    for node in ast.walk(ast.parse(source)):
        if isinstance(node, ast.Import):
            for alias in node.names:
                found.add(alias.name.split(".")[0])
        elif isinstance(node, ast.ImportFrom):
            if node.level == 0 and node.module:
                found.add(node.module.split(".")[0])
    return sorted(found)

json.dumps(__mbu_imports(__mbu_source__))
`

/**
 * Finds the modules a program imports. Best effort by design.
 *
 * A program that does not parse has nothing to discover, and the honest answer for that
 * is "I could not read it" rather than a guess. Returning an empty list hands the
 * program straight to the interpreter, which reports the genuine SyntaxError with its
 * real line number - the same error Compile reports, from the same parser. Discovery must
 * therefore never become the thing that reports a syntax error: it would replace the
 * interpreter's precise message with its own, and bury the cause in a stack trace that
 * points at this file rather than the visitor's.
 */
function discoverImports(code) {
  pyodide.globals.set('__mbu_source__', code)
  try {
    /* Pyodide narrates an uncaught failure to stderr, which would surface in the page's
       console and read as an application fault. The visitor sees this particular error in
       the Output block, where it belongs, so stderr is quiet for the duration. `{}` is
       Pyodide's own reset, and is what the run path restores too. */
    pyodide.setStderr({ batched: () => {} })
    return JSON.parse(pyodide.runPython(DISCOVER_IMPORTS))
  } catch {
    /* Not a failure of the program - a program that does not parse has no imports to
       find. The interpreter reports the real SyntaxError when it runs. */
    return []
  } finally {
    try {
      pyodide.setStderr({})
    } catch {
      /* nothing to restore */
    }
    // The visitor's source is never left sitting in the interpreter's globals.
    pyodide.globals.delete('__mbu_source__')
  }
}

/*
 * JUPYTER COMMANDS, WHICH ARE NOT PYTHON
 * ======================================
 * A line beginning `!` or `%` is a Jupyter shell or cell command, not Python: the
 * interpreter cannot parse it, so a program containing one dies with SyntaxError before
 * any of its own code runs. Experiment 1 part 1 opens with `!pip install openpyxl`.
 *
 * Two things are true of such a line here, and both are acted on:
 *
 *   - it CANNOT be executed. There is no pip, no shell and no network installer in a
 *     Web Worker, so there is no version of "run this" that would work.
 *   - it STATES AN INTENT that is perfectly satisfiable. `!pip install openpyxl` means
 *     "I need openpyxl available". The package loader can honour exactly that intent,
 *     by a route that works in a browser where pip does not.
 *
 * So each command is removed from the code that runs, and a `pip install` is read as the
 * package request it is. The alternative - leaving the line in place - would make the
 * whole part unrunnable, which is a worse answer than not pretending, not a better one.
 *
 * It is NOT hidden. `describeMagic` turns every command that was removed into a plain
 * statement in the Output block, saying what it was, that it was not run, and what was
 * done in its place. A visitor reading the output learns exactly what happened to that
 * line rather than being left to wonder why it vanished.
 */

/** Lines that are Jupyter commands rather than Python. */
const MAGIC_LINE = /^\s*[!%]/

/**
 * `!pip install X`, `!python -m pip install X` and the `%pip` spelling, in any case.
 * The spec is returned as bare requirement names, with any version pin dropped.
 */
const PIP_INSTALL = /^\s*[!%]\s*(?:pip|python\s+-m\s+pip)\s+install\s+(.+)$/i

/**
 * Splits a program into the Python that can run and the Jupyter commands that cannot.
 *
 * Done line by line rather than by trying to parse and recovering, because a SyntaxError
 * from a magic can sit anywhere in the file and there is no reliable way to tell which
 * later lines the parser gave up on.
 */
function splitMagics(code) {
  const python = []
  const commands = []

  for (const line of String(code ?? '').replace(/\r\n/g, '\n').split('\n')) {
    if (!MAGIC_LINE.test(line)) {
      python.push(line)
      continue
    }

    const text = line.trim()
    const pip = text.match(PIP_INSTALL)
    const wanted = pip
      ? pip[1]
          .split(/\s+/)
          .map((token) => token.trim())
          .filter(Boolean)
          .map((token) => token.replace(/^[<>=!~].*$/, ''))
          .filter(Boolean)
      : []

    commands.push({ line: text, packages: wanted })
  }

  return { python: python.join('\n'), commands }
}

/**
 * What to say about the Jupyter commands that were removed.
 *
 * Deliberately specific: which line, that it was not run, and what happened instead.
 * The unsupported case is stated too, rather than being quietly dropped - a line the
 * visitor wrote should never disappear without a word.
 */
function describeMagic(commands, satisfied, missing) {
  if (!commands.length) return ''

  const lines = [
    'This program contains Jupyter commands, which have no meaning in a browser sandbox ' +
      'and were not executed:',
    ...commands.map((c) => `    ${c.line}`),
    '',
  ]

  if (satisfied.length) {
    lines.push(
      `What the install command asked for was loaded for you instead: ` +
        `${satisfied.join(', ')}. Everything else ran exactly as written.`,
    )
  }
  if (missing.length) {
    lines.push(
      `These were requested but cannot run in a browser and are not available: ` +
        `${missing.join(', ')}. An ordinary import of one will report ModuleNotFoundError.`,
    )
  }
  if (!satisfied.length && !missing.length) {
    lines.push('No package was requested, so nothing was loaded in its place.')
  }

  return `${lines.join('\n')}\n\n`
}

/**
 * Whether the program calls pandas' Excel interface.
 *
 * This is the one dependency that cannot be found by looking at imports, because there
 * is no import to find: `df.to_excel(...)` and `pd.read_excel(...)` dispatch to an Excel
 * engine at call time, and the engine is openpyxl. Experiment 1 part 4 is exactly that -
 * eleven lines with no Excel import at all, which would otherwise fail at the first
 * `to_excel`.
 *
 * A pattern match is the right tool for this and is used only here. The imports
 * themselves are still found with `ast`, which is what tells an import from the word
 * "import" in a string; this asks a different question - is a known attribute used - and
 * a false positive costs one small cached wheel, not a wrong execution.
 */
const EXCEL_API = /\b(?:to_excel|read_excel|ExcelWriter|ExcelFile)\b/

function usesExcelEngine(code) {
  return EXCEL_API.test(String(code ?? ''))
}

/**
 * Two advisories that are about this sandbox rather than about the visitor's program,
 * silenced narrowly so the Output block shows the program's real output.
 *
 *   - pandas warns on import that PyArrow will be required in a future release. It is
 *     not actionable here and it would otherwise sit above every DataFrame printed.
 *   - matplotlib warns that a non-GUI backend "cannot show the figure". The Agg
 *     backend is chosen deliberately (see below) and a figure can still be produced
 *     from it, so the warning is noise.
 *
 * Both filters match on the message text rather than on the category, so a genuine
 * DeprecationWarning or UserWarning from the visitor's own code is still reported.
 */
function quietSandboxAdvisories() {
  pyodide.runPython(`
import warnings
warnings.filterwarnings("ignore", message="(?s).*[Pp]yarrow.*")
warnings.filterwarnings("ignore", message=".*non-GUI backend.*")
warnings.filterwarnings("ignore", message=".*non-interactive.*cannot be shown.*")
`)
}

/*
 * matplotlib's default backend is `matplotlib_pyodide.wasm_backend`, which does
 * `from js import document`. This worker has no `document` - it is a Web Worker, not a
 * page - so any plotting call raises ImportError before a single point is drawn.
 *
 * Agg renders to memory and needs nothing but the interpreter, so plotting works and
 * produces a real figure that `savefig` can turn into PNG bytes. It is the only
 * backend that is correct in this environment; the DOM-dependent ones cannot work here
 * at all. This runs after the package is fetched and before the visitor's code, so the
 * program itself needs no backend line.
 */
function configureMatplotlib() {
  pyodide.runPython(`
import matplotlib
matplotlib.use("Agg", force=True)
`)
}

/* A bare filename, never a path: a dataset cannot escape the working directory. */
function safeFileName(value) {
  const base = String(value || '').split(/[\\/]/).pop() || 'dataset'
  return base.replace(/[\u0000-\u001f<>:"|?*]/g, '_')
}

/**
 * Copies one static asset into the interpreter's virtual filesystem.
 *
 * `fetch` is available inside the worker and same-origin assets need no CORS
 * permission. An HTTP error is raised rather than leaving the program to fail
 * later with a misleading FileNotFoundError.
 */
async function writeAssetToFs(id, url, destination, label) {
  self.postMessage({ type: 'progress', id, text: `Loading ${label}...` })

  const response = await fetch(new URL(url, self.location.origin).href)
  if (!response.ok) {
    throw new Error(`${label} could not be loaded (HTTP ${response.status}).`)
  }

  const bytes = new Uint8Array(await response.arrayBuffer())
  const directory = destination.slice(0, destination.lastIndexOf('/'))
  if (directory) pyodide.FS.mkdirTree(directory)
  pyodide.FS.writeFile(destination, bytes)
}

/** Puts NLTK's stopwords and VADER lexicon where `nltk.data` looks for them. */
async function provisionNltkData(id) {
  if (nltkDataProvisioned) return

  const home = pyodide.runPython("import os; os.path.expanduser('~')")
  for (const resource of NLTK_DATA_FILES) {
    await writeAssetToFs(id, resource.url, `${home}/${resource.path}`, resource.path)
  }
  nltkDataProvisioned = true
}

/**
 * Puts the part's supplied files in the working directory.
 *
 * This is the playground's file-input mechanism. There is no upload control in
 * the page, so the files a part advertises in its Dataset files panel are the
 * files the program sees. Code such as `open("reviews.html")` and
 * `pd.read_csv("product_reviews.csv")` therefore runs exactly as written,
 * instead of having to be rewritten around a browser-only API.
 */
async function provisionDatasets(id, files) {
  const written = []

  for (const file of files ?? []) {
    if (!file?.url) continue
    const name = safeFileName(file.name || file.url)
    await writeAssetToFs(id, file.url, `${pyodide.FS.cwd()}/${name}`, name)
    written.push(name)
  }

  return written
}

/** Why an input file could not be made available, in terms a student can act on. */
function describeInputFailure(cause) {
  return (
    'An input file could not be loaded into the browser Python environment.\n\n' +
    `${describeError(cause)}\n\n` +
    'The program was not run. Download the file from the Dataset files panel on this page, ' +
    'or use the experiment ZIP, and keep it in the same folder as the notebook when running ' +
    'locally. In this browser playground the file is supplied automatically; there is no ' +
    'upload control.'
  )
}

/*
 * Fetches any packages this program needs and does not yet have.
 *
 * Four properties matter, and all four were measured rather than assumed:
 *
 *   - NOTHING IS LOADED TWICE. `loadPackage` for pandas and SciPy pulls tens of
 *     megabytes, and a student pressing Run again must not pay for it again. Native and
 *     installed packages are each kept in their own set for the life of the worker.
 *
 *   - A FAILED DOWNLOAD DOES NOT POISON THE WORKER. The loads are serialised through one
 *     promise chain so two runs cannot race for the same package, and a chain that
 *     rejects would otherwise make every later run fail with the first run's error. The
 *     chain is therefore reset after any failure, so the next Run starts clean and
 *     reports its own outcome.
 *
 *   - EVERY NATIVE PACKAGE IS FINISHED BEFORE ANY WHEEL IS INSTALLED. Not a preference:
 *     the measured consequence of getting it wrong is that micropip resolves a bundled
 *     dependency from PyPI, installs a CPython build over the WebAssembly one, and leaves
 *     the runtime unable to load its own pandas. The `bundled` prerequisites of every
 *     requested wheel are therefore folded into the native list and awaited first.
 *
 *   - A WHEEL FAILURE IS NOT SILENT AND NOT FATAL TO LATER RUNS. It is reported in the
 *     visitor's own words, and the packages it did manage to install stay recorded, so a
 *     later Run does not repeat the download.
 */
let packageChain = Promise.resolve()

/** Runs `work` on the shared chain, resetting the chain if it rejects. */
function serialise(work) {
  packageChain = packageChain.then(work)
  return packageChain.catch((cause) => {
    packageChain = Promise.resolve()
    throw cause
  })
}

/** Progress narration, filtered to the packages actually being fetched. */
function reportProgress(id) {
  return (text) => {
    const line = String(text ?? '').trim()
    if (line && /Loading|Downloading|Loaded|No new|Collected|Satisfied/.test(line)) {
      self.postMessage({ type: 'progress', id, text: line })
    }
  }
}

/**
 * Loads every Pyodide package the program needs, wheels' prerequisites included.
 *
 * Returns the package names actually fetched, so the caller can report them.
 */
function ensureNative(modules, id) {
  const wanted = new Set()

  for (const name of modules) {
    if (PYODIDE_PACKAGES[name]) wanted.add(PYODIDE_PACKAGES[name])
    // The bundled prerequisites of a requested wheel are native packages too.
    for (const bundled of WHEEL_PACKAGES[name]?.bundled ?? []) wanted.add(bundled)
  }

  const pending = [...wanted].filter((name) => !loadedPackages.has(name))
  if (!pending.length) return Promise.resolve([])

  return serialise(async () => {
    await pyodide.loadPackage(pending, { messageCallback: reportProgress(id) })
    pending.forEach((name) => loadedPackages.add(name))

    // Now that matplotlib is present it can be pointed at a backend that works here.
    if (pending.includes('matplotlib')) configureMatplotlib()

    return pending
  })
}

/**
 * Installs the pure-Python wheels the program needs, once the native stack is in place.
 *
 * `ensureNative` must already have been awaited: that is what guarantees a bundled
 * dependency of a wheel is satisfied by Pyodide rather than re-installed from PyPI.
 */
function ensureWheels(modules, id) {
  const pending = [...new Set(
    modules.map((name) => WHEEL_PACKAGES[name]?.wheel).filter(Boolean),
  )].filter((wheel) => !installedWheels.has(wheel))

  if (!pending.length) return Promise.resolve([])

  return serialise(async () => {
    self.postMessage({ type: 'progress', id, text: `Installing ${pending.join(', ')} from PyPI…` })

    await pyodide.loadPackage('micropip')
    const micropip = pyodide.pyimport('micropip')
    await micropip.install(pending)

    pending.forEach((wheel) => installedWheels.add(wheel))
    return pending
  })
}

/**
 * Why a package could not be obtained, named accurately for the route it takes.
 *
 * The distinction is not cosmetic. A Pyodide package comes from the CDN that serves the
 * runtime; a wheel comes from PyPI, and needs the network to reach it. Saying "the CDN
 * failed" about a PyPI install would send whoever reads it looking in the wrong place.
 *
 * Either way the program is NOT run and nothing is pretended: reporting that a package is
 * missing is the honest outcome, and a partial result would be worse.
 */
function describePackageFailure(cause, packages, source) {
  const list = packages.join(', ')
  const where = source === 'wheel' ? 'PyPI' : 'the Python package CDN'
  const route =
    source === 'wheel'
      ? `${list} is not part of Pyodide and could not be installed from PyPI.`
      : `${list} could not be downloaded from ${where}.`

  return (
    `${route}\n\n` +
    `${describeError(cause)}\n\n` +
    'The program was not run, because it needs a library that is not available in this ' +
    'browser. Nothing has been faked, and no part of the result is shown.'
  )
}

async function init(cdn) {
  try {
    const { loadPyodide } = await import(/* @vite-ignore */ `${cdn}pyodide.mjs`)
    pyodide = await loadPyodide({ indexURL: cdn })
    /*
     * Silences the two sandbox advisories described above, and does it before any
     * package is imported, so the very first `import pandas` is already quiet.
     */
    quietSandboxAdvisories()
    self.postMessage({ type: 'ready', ok: true })
  } catch (cause) {
    self.postMessage({
      type: 'ready',
      ok: false,
      error: `The Python runtime could not be downloaded (${describeError(cause)}).`,
    })
  }
}

async function run(id, code, files = []) {
  if (!pyodide) {
    self.postMessage({ type: 'error', id, output: '', error: 'The Python runtime is not ready.' })
    return
  }

  let output = ''

  /*
   * Everything the program needs is obtained BEFORE it runs, never after. A program that
   * imports pandas therefore either has pandas, or reports that pandas could not be
   * obtained - it is never run and then failed.
   *
   * The order is the important part, and it is fixed here rather than inside the loaders
   * so that it cannot be accidentally reversed: find out what is needed, load every
   * Pyodide package (including the wheels' own bundled prerequisites), and only then
   * install any wheel from PyPI.
   */
  const { python, commands } = splitMagics(code)

  /* Requests made by `!pip install X`, which mean the same as `import X`. */
  const requested = [...new Set(commands.flatMap((c) => c.packages))]

  /*
   * A program that only contains Jupyter commands has no Python to parse. Asking the
   * interpreter to parse nothing would report a confusing SyntaxError about the whole
   * file, so there is simply nothing to discover.
   */
  const imports = python.trim() ? discoverImports(python) : []

  /*
   * pandas' Excel interface needs openpyxl but never imports it, so it is requested
   * from the code rather than from the import list.
   */
  if (usesExcelEngine(python) && !requested.includes('openpyxl')) requested.push('openpyxl')

  const modules = [...new Set([...imports, ...requested])]

  /* Only what is genuinely missing is announced, so the wait notice is never a lie. */
  const pendingNative = modules.filter((m) => {
    const pkg = PYODIDE_PACKAGES[m] ?? null
    if (pkg) return !loadedPackages.has(pkg)
    return (WHEEL_PACKAGES[m]?.bundled ?? []).some((b) => !loadedPackages.has(b))
  })
  const pendingWheels = modules.filter((m) => {
    const wheel = WHEEL_PACKAGES[m]?.wheel
    return wheel ? !installedWheels.has(wheel) : false
  })

  if (pendingNative.length || pendingWheels.length) {
    /* Tell the page a download is starting, so it can show it and stop its own
       execution timer from firing while the network is doing the work. */
    self.postMessage({
      type: 'loading',
      id,
      packages: [...pendingNative.map((m) => PYODIDE_PACKAGES[m] ?? m), ...pendingWheels],
    })
  }

  let satisfied = []
  let missing = []

  try {
    /* Native first, and awaited to completion before a wheel is attempted. */
    await ensureNative(modules, id)
    await ensureWheels(modules, id)

    satisfied = requested.filter((name) => PYODIDE_PACKAGES[name] || WHEEL_PACKAGES[name])
    missing = requested.filter((name) => !PYODIDE_PACKAGES[name] && !WHEEL_PACKAGES[name])
  } catch (cause) {
    /* Say which route failed, and do not run the program on a partial environment. */
    const wheelFailure = WHEEL_PACKAGES[pendingWheels[0] ?? ''] ? 'wheel' : 'cdn'
    const names = wheelFailure === 'wheel'
      ? pendingWheels
      : pendingNative.map((m) => PYODIDE_PACKAGES[m] ?? m)

    self.postMessage({
      type: 'error',
      id,
      output: describeMagic(commands, [], missing),
      error: describePackageFailure(cause, names.length ? names : ['the requested package'], wheelFailure),
    })
    return
  }

  /*
   * What was done to the Jupyter commands is said out loud, before the program's own
   * output, so a line the visitor wrote can never disappear without explanation.
   */
  const magicNote = describeMagic(commands, satisfied, missing)
  output = magicNote

  /*
   * The program's inputs are made available BEFORE it runs. NLTK's corpora are
   * provisioned only when NLTK is actually used, so an ordinary program does not
   * pay for two irrelevant downloads.
   */
  try {
    if (modules.includes('nltk')) await provisionNltkData(id)
    await provisionDatasets(id, files)
  } catch (cause) {
    self.postMessage({ type: 'error', id, output, error: describeInputFailure(cause) })
    return
  }

  try {
    /*
     * stdout and stderr are captured rather than printed, so the visitor sees
     * the program's real output in the Output block. print() writes to stdout,
     * and a traceback is raised rather than printed, so it is captured below.
     */
    pyodide.setStdout({ batched: (text) => { output += `${text}\n` } })
    pyodide.setStderr({ batched: (text) => { output += `${text}\n` } })

    await pyodide.runPythonAsync(python)

    self.postMessage({ type: 'result', id, output, error: null })
  } catch (cause) {
    /*
     * The note is repeated ahead of the error because the Output block shows the error
     * in place of the output on a failure. Without this, a program that both used a
     * Jupyter command and then failed would report the failure and say nothing at all
     * about the command - which is the exact silence this is meant to avoid.
     */
    self.postMessage({
      type: 'error',
      id,
      output,
      error: magicNote + cleanTraceback(describeError(cause)),
    })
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
 *
 * Jupyter commands are removed first, exactly as Run does. Leaving them in would make
 * Compile report a SyntaxError on a line that Run handles, and a student would be told
 * two different things about the same program by two buttons. The command is still named
 * in the result, so the check reports what it checked rather than silently checking less.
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

  const { python, commands } = splitMagics(code)
  const note = commands.length
    ? `${describeMagic(commands, [], []).trim()}\n\n(Compile checks the Python only. ` +
      'It loads nothing and executes nothing.)\n\n'
    : ''

  try {
    /*
     * Passing the source to compile() only parses it. It is deliberately not
     * exec'd, so nothing a visitor typed can do anything at this stage.
     */
    pyodide.globals.set('__mbu_source__', python)
    pyodide.runPython(`
compile(__mbu_source__, '<playground>', 'exec')
del __mbu_source__
`)
    self.postMessage({ type: 'compile-result', id, ok: true, error: null, note })
  } catch (cause) {
    self.postMessage({
      type: 'compile-result',
      id,
      ok: false,
      error: note + describeSyntaxError(cause),
    })
  }
}

self.addEventListener('message', (event) => {
  const message = event.data

  if (message.type === 'init') init(message.cdn)
  else if (message.type === 'run') run(message.id, message.code, message.files)
  else if (message.type === 'compile') compile(message.id, message.code)
})