/**
 * A small, dependency-free reader for the first worksheet of an .xlsx workbook.
 *
 * WHY THIS EXISTS
 * ---------------
 * The requirement is a readable table preview for Excel files "where practical".
 * An .xlsx is a ZIP archive of XML parts, and this project has no spreadsheet
 * dependency - adding one for a single preview would be a far larger change than
 * the feature. So this reads the two parts it needs directly:
 *
 *   xl/sharedStrings.xml   the text of every shared string
 *   xl/worksheets/sheet1.xml   the cells of the first sheet
 *
 * WHAT IT DOES NOT DO
 * -------------------
 * It is not a spreadsheet engine. It ignores styles, formulas, merged cells,
 * number formats, dates and every sheet after the first. A cell's value is shown
 * as stored. That is a preview, and it is labelled as one - the download is always
 * offered next to it, and the real application is where the formatting lives.
 *
 * EVERY FAILURE IS A SIGNAL, NOT A CRASH
 * --------------------------------------
 * Every rejection here is deliberate and every caller-visible outcome is the same:
 * the viewer says the preview is unavailable and offers the download. A workbook
 * that is password-protected, an old binary `.xls`, a ZIP64 archive, a browser
 * without `DecompressionStream` - none of them may produce a blank frame or an
 * unhandled rejection.
 */

/** The most cells rendered from one sheet. Enough to read a sheet, not to hang on one. */
const MAX_CELLS = 4000
/** The most rows rendered. A spreadsheet with more is not being previewed, it is being opened. */
const MAX_ROWS = 200

/** Raised for every expected failure, so the caller has one thing to catch. */
export class PreviewUnavailable extends Error {
  constructor(reason) {
    super(reason)
    this.name = 'PreviewUnavailable'
  }
}

/** Fetches a file and reads the first sheet of it. */
export async function readXlsxSheet(url) {
  let buffer
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    buffer = await response.arrayBuffer()
  } catch (error) {
    throw new PreviewUnavailable(`The workbook could not be downloaded (${error.message}).`)
  }

  const parts = await readZipEntries(buffer)
  const sheetPart = parts.get('xl/worksheets/sheet1.xml')
  if (!sheetPart) {
    throw new PreviewUnavailable('This workbook does not contain a first worksheet.')
  }

  const sharedPart = parts.get('xl/sharedStrings.xml')
  const sharedStrings = sharedPart ? parseSharedStrings(decodeXml(sharedPart)) : []

  return parseSheet(decodeXml(sheetPart), sharedStrings)
}

/* ------------------------------------------------------------------ *
 * ZIP reading
 * ------------------------------------------------------------------ */

const SIG_LOCAL = 0x04034b50
const SIG_CENTRAL = 0x02014b50
const SIG_EOCD = 0x06054b50

/**
 * Reads the named members out of a ZIP archive.
 *
 * The central directory is the index, so it is read first; each member is then
 * located through its local header rather than by scanning, which is both correct
 * for archives whose entries are not in order and much cheaper.
 *
 * ZIP64 is not handled. A lab workbook is not one, and guessing at the extended
 * field would be worse than declining the preview.
 */
async function readZipEntries(buffer) {
  const view = new DataView(buffer)
  const bytes = new Uint8Array(buffer)

  /* The end-of-central-directory record is at the very end, after a comment of
     unknown length, so it is searched for backwards. */
  const eocd = findLastSignature(view, SIG_EOCD)
  if (eocd < 0) throw new PreviewUnavailable('That file is not a readable Excel workbook.')

  const entryCount = view.getUint16(eocd + 10, true)
  const directoryOffset = view.getUint32(eocd + 16, true)

  if (directoryOffset === 0xffffffff || entryCount === 0xffff) {
    throw new PreviewUnavailable('This workbook is too large to preview in the browser.')
  }

  const wanted = new Set(['xl/sharedStrings.xml', 'xl/worksheets/sheet1.xml'])
  const found = new Map()

  let cursor = directoryOffset
  for (let i = 0; i < entryCount; i += 1) {
    if (cursor + 46 > bytes.length) break
    if (view.getUint32(cursor, true) !== SIG_CENTRAL) break

    const method = view.getUint16(cursor + 10, true)
    const compressedSize = view.getUint32(cursor + 20, true)
    const nameLength = view.getUint16(cursor + 28, true)
    const extraLength = view.getUint16(cursor + 30, true)
    const commentLength = view.getUint16(cursor + 32, true)
    const localOffset = view.getUint32(cursor + 42, true)

    const name = new TextDecoder().decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength))

    if (wanted.has(name) && !found.has(name) && localOffset + 30 <= bytes.length) {
      if (view.getUint32(localOffset, true) !== SIG_LOCAL) {
        throw new PreviewUnavailable('This workbook uses an archive layout that cannot be read here.')
      }
      /* The local header repeats the name and extra lengths, and they are allowed
         to differ from the central directory's copies, so these are the ones read. */
      const localNameLength = view.getUint16(localOffset + 26, true)
      const localExtraLength = view.getUint16(localOffset + 28, true)
      const start = localOffset + 30 + localNameLength + localExtraLength
      const end = start + compressedSize

      if (end > bytes.length) throw new PreviewUnavailable('This workbook appears to be incomplete.')
      found.set(name, await inflate(bytes.subarray(start, end), method))
    }

    cursor += 46 + nameLength + extraLength + commentLength
  }

  if (!found.size) {
    throw new PreviewUnavailable('The parts this preview needs are missing from that workbook.')
  }
  return found
}

/** The offset of the last occurrence of a 4-byte signature, or -1. */
function findLastSignature(view, signature) {
  for (let offset = view.byteLength - 4; offset >= 0; offset -= 1) {
    if (view.getUint32(offset, true) === signature) return offset
  }
  return -1
}

/**
 * Decompresses one ZIP member.
 *
 * Method 0 is stored, so the bytes are already the content. Method 8 is deflate,
 * which `DecompressionStream` can do natively under the name `deflate-raw` - the
 * raw variant, because a ZIP member carries no zlib wrapper.
 */
async function inflate(chunk, method) {
  if (method === 0) return chunk

  if (method !== 8) {
    throw new PreviewUnavailable('That workbook uses a compression method this browser cannot read.')
  }
  if (typeof DecompressionStream !== 'function') {
    throw new PreviewUnavailable('This browser cannot unpack the workbook. Download it to open it.')
  }

  try {
    const stream = new Blob([chunk]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
  } catch {
    throw new PreviewUnavailable('That workbook could not be unpacked. Download it to open it.')
  }
}

/** UTF-8 XML, with the byte-order mark removed if the writer left one. */
function decodeXml(bytes) {
  const text = new TextDecoder().decode(bytes)
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

/** Parses XML text, or reports that it is not XML at all. */
function parseXml(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.querySelector('parsererror')) {
    throw new PreviewUnavailable('That workbook is not readable XML.')
  }
  return doc
}

/* ------------------------------------------------------------------ *
 * Workbook XML
 * ------------------------------------------------------------------ */

/**
 * Every shared string, in order.
 *
 * `<si>` may hold one `<t>` or several runs that have to be concatenated - a run
 * split by formatting is still one string to the reader.
 */
function parseSharedStrings(text) {
  const doc = parseXml(text)
  return [...doc.getElementsByTagName('si')].map((si) =>
    [...si.getElementsByTagName('t')].map((t) => t.textContent ?? '').join(''),
  )
}

/**
 * The first sheet as a grid of strings.
 *
 * Cells are addressed by their `r` attribute ("B7") rather than by the order they
 * appear in, because a sparse sheet omits its empty cells and positional counting
 * would shift every value to the left.
 *
 * Only three cell types are read, which is what an .xlsx actually stores for
 * plain content:
 *
 *   t="s"           an index into the shared string table
 *   t="inlineStr"   the text is in the cell itself
 *   anything else   the `<v>` is the value - a number, a boolean, a date serial
 */
function parseSheet(text, sharedStrings) {
  const doc = parseXml(text)

  const rowsElement = doc.getElementsByTagName('sheetData')[0]
  if (!rowsElement) return { header: [], rows: [], truncated: false }

  const rows = []
  for (const rowElement of [...rowsElement.getElementsByTagName('row')]) {
    if (rows.length >= MAX_ROWS) {
      return { header: [], rows, truncated: true }
    }

    /*
     * Collect the cells by their `r` reference, then lay them out by column index.
     *
     * A sparse sheet omits its empty cells - row 2 below has an A and a C and no B -
     * so the reference is the only thing that says which column a value belongs to.
     * Counting cells positionally would shift every later value one column left.
     */
    const placed = new Map()
    for (const cell of [...rowElement.getElementsByTagName('c')]) {
      if (placed.size >= MAX_CELLS) break
      const column = columnIndexOf(cell.getAttribute('r'))
      /* A cell with no usable reference is placed at the next free column rather
         than at 0, so one odd cell cannot displace a whole row. */
      const index = column < 0 ? nextFreeColumn(placed) : column
      placed.set(index, cellValue(cell, sharedStrings))
    }

    const width = placed.size === 0 ? 0 : Math.max(...placed.keys()) + 1
    rows.push(Array.from({ length: width }, (_, column) => placed.get(column) ?? ''))
  }

  const width = rows.reduce((widest, row) => Math.max(widest, row.length), 0)

  /*
   * The first row becomes the header when it looks like one - short, and not
   * numeric. Lab spreadsheets nearly always have a header row; a data-only sheet
   * should not have its first record silently promoted into column headings.
   */
  const first = rows[0] ?? []
  const looksLikeHeader =
    first.length > 0 && first.length <= 40 && first.every((value) => value !== '' && !/^-?[\d.,]+$/.test(value))

  const header = looksLikeHeader ? first : Array.from({ length: width }, (_, i) => `Column ${i + 1}`)
  const body = looksLikeHeader ? rows.slice(1) : rows

  return { header, rows: body, truncated: rows.length >= MAX_ROWS }
}

/** "BC12" -> 54, i.e. the zero-based column index. -1 when there is no reference. */
function columnIndexOf(reference) {
  const letters = /^([A-Za-z]+)/.exec(String(reference ?? ''))?.[1]
  if (!letters) return -1

  let index = 0
  for (const character of letters.toUpperCase()) {
    index = index * 26 + (character.charCodeAt(0) - 64)
  }
  return index - 1
}

/** The lowest column index not already used, for a cell with no usable reference. */
function nextFreeColumn(placed) {
  let index = 0
  while (placed.has(index)) index += 1
  return index
}

/** The displayed text of one cell. */
function cellValue(cell, sharedStrings) {
  const type = cell.getAttribute('t')

  if (type === 'inlineStr') {
    return [...cell.getElementsByTagName('t')].map((t) => t.textContent ?? '').join('')
  }

  const raw = cell.getElementsByTagName('v')[0]?.textContent ?? ''
  if (type === 's') {
    const shared = sharedStrings[Number(raw)]
    return shared ?? ''
  }
  if (type === 'b') return raw === '1' ? 'TRUE' : 'FALSE'
  if (type === 'e') return raw
  return raw
}

/* ------------------------------------------------------------------ *
 * CSV / TSV
 * ------------------------------------------------------------------ */

/**
 * Parses delimited text into a grid, honouring quoted fields and embedded
 * newlines.
 *
 * A regex split would corrupt any field containing a comma inside quotes, which in
 * a lab dataset is not rare. A character walk is the same amount of code and is
 * actually correct.
 *
 * The delimiter comes from the file, not from a guess: a .tsv is tab-separated and
 * a .csv is comma-separated, and sniffing the first line is more robust than
 * either assumption when a .csv turns out to be semicolon-separated.
 */
export function parseDelimited(text, { delimiter } = {}) {
  const source = String(text ?? '').replace(/^﻿/, '')
  if (!source.trim()) return { header: [], rows: [], truncated: false }

  const separator = delimiter ?? sniffDelimiter(source)
  const grid = []
  let row = []
  let field = ''
  let quoted = false

  for (let i = 0; i < source.length; i += 1) {
    const character = source[i]

    if (quoted) {
      if (character === '"') {
        /* A doubled quote inside a quoted field is one literal quote. */
        if (source[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          quoted = false
        }
      } else {
        field += character
      }
      continue
    }

    if (character === '"' && field === '') {
      quoted = true
    } else if (character === separator) {
      row.push(field)
      field = ''
    } else if (character === '\n') {
      row.push(field)
      grid.push(row)
      row = []
      field = ''
    } else if (character !== '\r') {
      field += character
    }
  }

  /* Whatever the file ended with, if it was not a line break, is the last cell. */
  if (field !== '' || row.length) {
    row.push(field)
    grid.push(row)
  }

  if (!grid.length) return { header: [], rows: [], truncated: false }

  const truncated = grid.length > MAX_ROWS + 1
  const kept = grid.slice(0, MAX_ROWS + 1)
  const [header, ...rows] = kept

  return {
    header: header.map((value) => value.trim()),
    rows,
    truncated,
  }
}

/** The separator that appears most often outside quoted fields on the first line. */
function sniffDelimiter(source) {
  const firstLine = source.slice(0, source.indexOf('\n') === -1 ? source.length : source.indexOf('\n'))
  const candidates = [',', '\t', ';', '|']
  let best = ','
  let bestCount = 0

  for (const candidate of candidates) {
    let count = 0
    let quoted = false
    for (const character of firstLine) {
      if (character === '"') quoted = !quoted
      else if (character === candidate && !quoted) count += 1
    }
    if (count > bestCount) {
      best = candidate
      bestCount = count
    }
  }
  return best
}