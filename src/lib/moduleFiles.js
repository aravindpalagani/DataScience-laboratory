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

  /* Everything else, named explicitly so the refusal is a decision and not an oversight. */
  doc: MODULE_FILE_KIND.UNSUPPORTED,
  docx: MODULE_FILE_KIND.UNSUPPORTED,
  ppt: MODULE_FILE_KIND.UNSUPPORTED,
  pptx: MODULE_FILE_KIND.UNSUPPORTED,
  rtf: MODULE_FILE_KIND.UNSUPPORTED,
  zip: MODULE_FILE_KIND.UNSUPPORTED,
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
  [MODULE_FILE_KIND.TABLE]: 'Table (CSV)',
  [MODULE_FILE_KIND.SPREADSHEET]: 'Excel workbook',
  [MODULE_FILE_KIND.UNSUPPORTED]: 'Document',
}

/** The lower-cased extension of a filename, including the dot. */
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
 * @param {{name?: string, url?: string}} file
 * @returns {{kind: string, extension: string, label: string, name: string,
 *            url: string, size: number|null, previewable: boolean}}
 */
export function classifyModuleFile(file) {
  const name = String(file?.name || '').trim() || 'file'
  const extension = extensionOf(name)
  const kind = EXTENSION_KINDS[extension] ?? MODULE_FILE_KIND.UNSUPPORTED

  return {
    kind,
    extension,
    label: KIND_LABELS[kind],
    name,
    url: String(file?.url || ''),
    size: Number.isFinite(file?.size) ? file.size : null,
    /*
     * Whether this page will attempt an in-browser view. False means the page
     * states the format and offers the download - which is the honest outcome, not
     * a failure state.
     */
    previewable: kind !== MODULE_FILE_KIND.UNSUPPORTED,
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

/** The `accept` attribute for a module file input. Mirrors the server allowlist. */
export const MODULE_FILE_ACCEPT = [
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.xlsm',
  '.ppt',
  '.pptx',
  '.csv',
  '.tsv',
  '.txt',
  '.md',
  '.rtf',
  '.zip',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.avif',
  '.bmp',
].join(',')