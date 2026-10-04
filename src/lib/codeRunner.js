/**
 * Language definitions for the public code playground.
 *
 * Two separate questions are answered here, and they must not be conflated:
 *
 *   canRun(language)     - can this language actually be executed in the browser
 *   canCompile(language) - can its syntax be checked without executing it
 *
 * Nothing here ever claims a language compiles or runs when it cannot. Python is
 * genuinely executed, in a sandboxed Web Worker via Pyodide - see
 * lib/pyodideRunner.js. Everything else reports honestly that execution is not
 * available, which is the behaviour the brief requires.
 */

/** File extension used when downloading, chosen from the selected language. */
const EXTENSIONS = {
  python: 'py',
  javascript: 'js',
  java: 'java',
  c: 'c',
  cpp: 'cpp',
  csharp: 'cs',
  sql: 'sql',
  html: 'html',
  bash: 'sh',
}

/**
 * Language catalogue for the editor's picker.
 *
 * `runnable` is the only field that decides whether Run and Compile do anything.
 * `grammar` maps to a Prism grammar; Prism ships those separately and a missing
 * one degrades to plain, still-safe text rather than pretending.
 */
export const LANGUAGES = [
  {
    id: 'python',
    label: 'Python',
    grammar: 'python',
    extension: 'py',
    runnable: true,
    note: 'Runs for real in a sandboxed browser worker (Pyodide).',
  },
  {
    id: 'javascript',
    label: 'JavaScript',
    grammar: 'javascript',
    extension: 'js',
    runnable: false,
    note: 'Not executed here — JavaScript runs in this page already, and the lab does not execute visitor code in the page.',
  },
  {
    id: 'java',
    label: 'Java',
    grammar: 'java',
    extension: 'java',
    runnable: false,
    note: 'Execution is not available for Java in the browser.',
  },
  {
    id: 'c',
    label: 'C',
    grammar: 'c',
    extension: 'c',
    runnable: false,
    note: 'Execution is not available for C in the browser.',
  },
  {
    id: 'cpp',
    label: 'C++',
    grammar: 'cpp',
    extension: 'cpp',
    runnable: false,
    note: 'Execution is not available for C++ in the browser.',
  },
  {
    id: 'csharp',
    label: 'C#',
    grammar: 'csharp',
    extension: 'cs',
    runnable: false,
    note: 'Execution is not available for C# in the browser.',
  },
  {
    id: 'sql',
    label: 'SQL',
    grammar: 'sql',
    extension: 'sql',
    runnable: false,
    note: 'Execution is not available for SQL in the browser.',
  },
  {
    id: 'html',
    label: 'HTML',
    grammar: 'markup',
    extension: 'html',
    runnable: false,
    note: 'Execution is not available for HTML in the browser.',
  },
  {
    id: 'bash',
    label: 'Shell / Bash',
    grammar: 'bash',
    extension: 'sh',
    runnable: false,
    note: 'Execution is not available for shell scripts in the browser.',
  },
]

const BY_ID = new Map(LANGUAGES.map((language) => [language.id, language]))

export const DEFAULT_LANGUAGE = 'python'

/** The catalogue entry, or null for an unknown id. */
export function getLanguage(id) {
  return BY_ID.get(id) ?? null
}

/** The extension a download should use for this language. */
export function extensionFor(id) {
  return getLanguage(id)?.extension ?? 'txt'
}

/**
 * Whether Run/Compile can genuinely do anything for this language.
 *
 * Used to decide between running the code and saying plainly that it cannot be
 * executed - never the reverse.
 */
export function canExecute(id) {
  return getLanguage(id)?.runnable === true
}

/** The sentence shown when a language cannot be executed here. */
export function executionUnavailable(id) {
  const language = getLanguage(id)
  const name = language?.label ?? id
  return (
    `Execution is not available for ${name} in the browser.\n\n` +
    (language?.note ?? 'This playground only executes Python.') +
    '\n\nThe code above is still yours to copy, edit, save and download.'
  )
}

/**
 * A filename for "Save As" that does not collide with the lab's own file.
 *
 * The visitor's name replaces the stem, so saving as "my_solution" never
 * overwrites the canonical experiment file.
 */
export function suggestFileName(original, stem) {
  const safeStem =
    String(stem || 'solution')
      .trim()
      .replace(/[^\w.-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || 'solution'

  const dot = String(original || '').lastIndexOf('.')
  const originalStem = dot > 0 ? original.slice(0, dot) : original

  return `${safeStem}${original && originalStem ? `-${originalStem}` : ''}`
}