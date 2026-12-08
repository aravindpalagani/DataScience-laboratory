/**
 * What kind of thing a module file is, and therefore how it can honestly be shown.
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * A module carries teaching material, and that material arrives in formats the
 * browser cannot render. The temptation is to hand every file to an `<embed>` and
 * let the browser decide. That produces a blank frame, or the browser's own
 * download prompt, presented as though the viewer had failed - which is worse
 * than saying up front that the format is not previewable here.
 *
 * So the kind is decided from the file's own extension, in one place, and the
 * viewer asks this module what to do rather than guessing. Anything not listed as
 * previewable returns `unsupported`, and the page then says so plainly and offers
 * the download. Nothing is ever claimed to be previewed when it is not.
 *
 * The extension is used rather than a stored content type because that is the one
 * thing an uploaded file is certain to have: browsers disagree wildly about what
 * they report for the same file, and Supabase serves whatever was sent at upload
 * time. The original filename is preserved on upload precisely so this can work.
 */

/** The kinds the viewer knows how to handle. */
export const MODULE_FILE_KIND = {
  PDF: 'pdf',
  IMAGE: 'image',
  TEXT: 'text',
  TABLE: 'table',
  SPREADSHEET: 'spreadsheet',
  CODE: 'code',
  NOTEBOOK: 'notebook',
  DOCUMENT: 'document',
  PRESENTATION: 'presentation',
  ARCHIVE: 'archive',
  UNSUPPORTED: 'unsupported',
}

const EXTENSION_KINDS = {
  /* Rendered by the browser's own PDF viewer. */
  pdf: MODULE_FILE_KIND.PDF,

  /* Rendered as an image. */
  jpg: MODULE_FILE_KIND.IMAGE,
  jpeg: MODULE_FILE_KIND.IMAGE,
  png: MODULE_FILE_KIND.IMAGE,
  webp: MODULE_FILE_KIND.IMAGE,
  gif: MODULE_FILE_KIND.IMAGE,
  avif: MODULE_FILE_KIND.IMAGE,
  bmp: MODULE_FILE_KIND.IMAGE,

  /* Shown as readable text in a <pre>. */
  txt: MODULE_FILE_KIND.TEXT,
  md: MODULE_FILE_KIND.TEXT,
  log: MODULE_FILE_KIND.TEXT,

  /*
   * Delimited text. A real table preview, parsed in the browser.
   *
   * `rtf` is deliberately NOT here: it is plain text with control words, and
   * showing it verbatim would show the markup rather than the document. It falls
   * through to `unsupported` and downloads instead.
   */
  csv: MODULE_FILE_KIND.TABLE,
  tsv: MODULE_FILE_KIND.TABLE,

  /*
   * xlsx/xlsm are ZIP containers holding XML, and this project reads the first
   * sheet of one directly - see lib/xlsx.js. `.xls` is the older binary format,
   * has no equivalent reading here, and so downloads rather than pretending.
   */
  xlsx: MODULE_FILE_KIND.SPREADSHEET,
  xlsm: MODULE_FILE_KIND.SPREADSHEET,
  xls: MODULE_FILE_KIND.UNSUPPORTED,

  /*
   * Source files are shown as text. They are never executed or rendered as HTML:
   * the viewer puts the decoded source in a <pre>, which is the honest way to
   * inspect a .py, .js or .html teaching file in the browser.
   */
  py: MODULE_FILE_KIND.CODE,
  java: MODULE_FILE_KIND.CODE,
  c: MODULE_FILE_KIND.CODE,
  cpp: MODULE_FILE_KIND.CODE,
  js: MODULE_FILE_KIND.CODE,
  html: MODULE_FILE_KIND.CODE,
  css: MODULE_FILE_KIND.CODE,
  ipynb: MODULE_FILE_KIND.NOTEBOOK,

  /* Office documents and archives: listed and downloadable, never pretended. */
  doc: MODULE_FILE_KIND.DOCUMENT,
  docx: MODULE_FILE_KIND.DOCUMENT,
  ppt: MODULE_FILE_KIND.PRESENTATION,
  pptx: MODULE_FILE_KIND.PRESENTATION,
  zip: MODULE_FILE_KIND.ARCHIVE,
  rtf: MODULE_FILE_KIND.UNSUPPORTED,
}

/**
 * The plain-language label shown as the file's "type".
 *
 * Used in the file list and on the viewer page, so a student is told what they
 * have without having to know what an extension means.
 */
const KIND_LABELS = {
  [MODULE_FILE_KIND.PDF]: 'PDF document',
  [MODULE_FILE_KIND.IMAGE]: 'Image',
  [MODULE_FILE_KIND.TEXT]: 'Text file',
  [MODULE_FILE_KIND.TABLE]: 'Table',
  [MODULE_FILE_KIND.SPREADSHEET]: 'Excel workbook',
  [MODULE_FILE_KIND.CODE]: 'Source code',
  [MODULE_FILE_KIND.NOTEBOOK]: 'Jupyter notebook',
  [MODULE_FILE_KIND.DOCUMENT]: 'Word document',
  [MODULE_FILE_KIND.PRESENTATION]: 'PowerPoint presentation',
  [MODULE_FILE_KIND.ARCHIVE]: 'ZIP archive',
  [MODULE_FILE_KIND.UNSUPPORTED]: 'Document',
}

/** More specific labels than the broad kind, for the material students receive. */
const EXTENSION_LABELS = {
  pdf: 'PDF document',
  doc: 'Word document',
  docx: 'Word document',
  xls: 'Excel workbook (legacy)',
  xlsx: 'Excel workbook',
  xlsm: 'Excel workbook (macro-enabled)',
  ppt: 'PowerPoint presentation',
  pptx: 'PowerPoint presentation',
  csv: 'CSV table',
  tsv: 'TSV table',
  txt: 'Text file',
  md: 'Markdown file',
  rtf: 'Rich text document',
  zip: 'ZIP archive',
  py: 'Python source',
  java: 'Java source',
  c: 'C source',
  cpp: 'C++ source',
  js: 'JavaScript source',
  html: 'HTML document',
  css: 'Stylesheet',
  ipynb: 'Jupyter notebook',
  jpg: 'Image',
  jpeg: 'Image',
  png: 'Image',
  webp: 'Image',
  gif: 'Image',
  avif: 'Image',
  bmp: 'Image',
}

/** Formats the viewer can actually show, rather than merely list. */
const PREVIEWABLE_KINDS = new Set([
  MODULE_FILE_KIND.PDF,
  MODULE_FILE_KIND.IMAGE,
  MODULE_FILE_KIND.TEXT,
  MODULE_FILE_KIND.TABLE,
  MODULE_FILE_KIND.SPREADSHEET,
  MODULE_FILE_KIND.CODE,
  MODULE_FILE_KIND.NOTEBOOK,
])

/**
 * Every extension a module may carry.
 *
 * The brief names PDF, PowerPoint, Excel, Word, TXT/CSV, source code and ZIP.
 * The older Markdown/TSV/RTF/image formats are kept because existing modules
 * already use them; removing one would strand a file that is already published.
 */
export const MODULE_FILE_EXTENSIONS = [
  '.pdf',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.xlsm',
  '.doc',
  '.docx',
  '.txt',
  '.csv',
  '.tsv',
  '.md',
  '.rtf',
  '.py',
  '.java',
  '.c',
  '.cpp',
  '.js',
  '.html',
  '.css',
  '.ipynb',
  '.zip',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.avif',
  '.bmp',
]

const MODULE_FILE_EXTENSION_SET = new Set(MODULE_FILE_EXTENSIONS)

/** The sentence shown under the upload control. */
export const MODULE_FILE_TYPE_SUMMARY =
  'PDF, PowerPoint, Excel, Word, TXT/CSV, Python/Java/C/C++/JavaScript/HTML/CSS, Jupyter notebooks, ZIP and images'

/** Default per-file ceiling. The server can lower or raise it with MODULE_FILE_MAX_MB. */
export const DEFAULT_MODULE_MAX_BYTES = 100 * 1024 * 1024

/** The `accept` attribute for a module file input. Mirrors the server allowlist. */
export const MODULE_FILE_ACCEPT = MODULE_FILE_EXTENSIONS.join(',')

/** The lower-cased extension of a filename, without the dot. */
export function extensionOf(name) {
  const base = String(name ?? '')
    .split(/[\\/]/)
    .pop()
    ?.trim()
  if (!base) return ''
  const dot = base.lastIndexOf('.')
  /* A leading dot is a dotfile, not an extension; a trailing dot is not one either. */
  if (dot <= 0 || dot === base.length - 1) return ''
  return base.slice(dot + 1).toLowerCase()
}

/**
 * Decides how one module file should be presented.
 *
 * @param {{name?: string, url?: string, size?: number, mimeType?: string}} file
 * @returns {{kind: string, extension: string, label: string, name: string,
 *            url: string, size: number|null, mimeType: string|null,
 *            previewable: boolean}}
 */
export function classifyModuleFile(file) {
  const name = String(file?.name || '').trim() || 'file'
  const extension = extensionOf(name)
  const kind = EXTENSION_KINDS[extension] ?? MODULE_FILE_KIND.UNSUPPORTED

  return {
    kind,
    extension,
    label: EXTENSION_LABELS[extension] || KIND_LABELS[kind] || 'File',
    name,
    url: String(file?.url || ''),
    size: Number.isFinite(file?.size) ? file.size : null,
    mimeType: typeof file?.mimeType === 'string' ? file.mimeType : null,
    /*
     * Whether this page will attempt an in-browser view. False means the page
     * states the format and offers the download - which is the honest outcome, not
     * a failure state.
     */
    previewable: PREVIEWABLE_KINDS.has(kind),
  }
}

/** Bytes as a short human string. Empty for an unknown size, never "NaN". */
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/**
 * The sentence shown when a file cannot be shown.
 *
 * Named per kind, so "this browser cannot display a Word document" is more useful
 * to a student than a generic apology.
 */
export function unsupportedReason(file) {
  const extension = extensionOf(file?.name)
  const name = extension ? `.${extension} file` : 'file of this type'
  return `This browser cannot display a ${name} on the page. Download it and open it in the application it belongs to.`
}

/**
 * Checks a file before a single byte is sent.
 *
 * The server repeats both checks with its own authoritative limit. This pass is
 * what lets the form say which queued file failed and why without making a
 * request, especially for a large multi-file drop where one bad file should not
 * hold up the rest.
 *
 * @returns {{ok: true, extension: string} | {ok: false, message: string}}
 */
export function validateModuleFile(file, { maxBytes = DEFAULT_MODULE_MAX_BYTES } = {}) {
  if (!file) return { ok: false, message: 'No file was selected.' }

  const name = String(file.name || 'file')
  const extension = extensionOf(name)
  if (!extension || !MODULE_FILE_EXTENSION_SET.has(`.${extension}`)) {
    return {
      ok: false,
      message: `${name} is not an accepted learning-material format. Accepted: ${MODULE_FILE_EXTENSIONS.join(', ')}.`,
    }
  }

  const size = Number(file.size)
  if (!Number.isFinite(size) || size <= 0) {
    return { ok: false, message: `${name} is empty, so it cannot be uploaded.` }
  }

  if (Number.isFinite(maxBytes) && maxBytes > 0 && size > maxBytes) {
    return {
      ok: false,
      message: `${name} is ${formatBytes(size)}, over the ${formatBytes(maxBytes)} limit for one module file.`,
    }
  }

  return { ok: true, extension }
}

/**
 * Reads the limit from the server that will enforce it.
 *
 * The value is configuration, not a credential, and is served without the
 * service key. A static preview or a network failure simply falls back to the
 * same 100 MB default the server ships with, so the form still works.
 */
export async function fetchModuleUploadConfig({ signal } = {}) {
  try {
    const response = await fetch('/api/upload?config=moduleFile', {
      headers: { accept: 'application/json' },
      cache: 'no-store',
      signal,
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)

    const body = await response.json()
    const maxBytes = Number(body?.maxBytes)
    if (!Number.isFinite(maxBytes) || maxBytes <= 0) throw new Error('bad limit')

    return {
      maxBytes,
      extensions: Array.isArray(body?.extensions) && body.extensions.length > 0
        ? body.extensions
        : MODULE_FILE_EXTENSIONS,
      source: 'server',
    }
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    return {
      maxBytes: DEFAULT_MODULE_MAX_BYTES,
      extensions: MODULE_FILE_EXTENSIONS,
      source: 'default',
    }
  }
}
