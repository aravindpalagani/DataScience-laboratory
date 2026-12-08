import { useEffect, useState } from 'react'

import { MODULE_FILE_KIND, classifyModuleFile, unsupportedReason } from '../lib/moduleFiles.js'
import { PreviewUnavailable, parseDelimited, readXlsxSheet } from '../lib/xlsx.js'
import Icon from './Icon.jsx'

/**
 * Shows one module file, using a viewer its format can honestly use.
 *
 * THE RULE THIS ENFORCES
 * ----------------------
 * A format the browser cannot render is never handed to a viewer that will fail
 * quietly. `.docx`, `.pptx`, `.zip` and the rest are not previewed, and this
 * component says so in plain words and offers the download instead. Pretending
 * otherwise - an empty frame, or the browser's own "cannot display" page framed as
 * though it were our viewer - is worse than admitting the limit, because a student
 * cannot tell the difference between a broken file and a format we chose not to
 * render.
 *
 * PDF and images are rendered by the browser itself, which is the best possible
 * result and needs no library. Text and delimited data are read here. A workbook's
 * first sheet is read here too - see lib/xlsx.js - and its limits are stated in
 * the caption rather than left for the reader to discover.
 *
 * EVERY LOAD FAILS SAFELY. A file that will not download, an .xlsx whose parts are
 * unreadable, an old binary .xls: each ends at the same place - a stated reason,
 * and the download button. None of them may leave a blank frame behind.
 */

/** How much text is shown. Beyond this it is a file to open, not a page to read. */
const MAX_TEXT_CHARACTERS = 200_000

export default function ModuleFileViewer({ file }) {
  const info = classifyModuleFile(file)

  /*
   * One status for every asynchronous path, so there is exactly one place that
   * decides what is on screen. `previews` is reset whenever the file changes, which
   * is what stops the previous file's table appearing under the new file's name
   * while the new one loads.
   */
  const [state, setState] = useState({ status: 'idle', data: null, error: null })

  useEffect(() => {
    if (!info.previewable) {
      setState({ status: 'unsupported', data: null, error: null })
      return undefined
    }

    let cancelled = false
    setState({ status: 'loading', data: null, error: null })

    const load = async () => {
      try {
        if (info.kind === MODULE_FILE_KIND.TEXT || info.kind === MODULE_FILE_KIND.CODE) {
          const text = await fetchText(info.url)
          if (cancelled) return
          setState({ status: 'ready', data: { text }, error: null })
          return
        }

        if (info.kind === MODULE_FILE_KIND.NOTEBOOK) {
          const text = await fetchText(info.url)
          const notebook = readNotebook(text)
          if (cancelled) return
          setState({ status: 'ready', data: { notebook }, error: null })
          return
        }

        if (info.kind === MODULE_FILE_KIND.TABLE) {
          const text = await fetchText(info.url)
          const sheet = parseDelimited(text, {
            /* A .tsv is tab-separated by definition; a .csv is sniffed. */
            delimiter: info.extension === 'tsv' ? '\t' : undefined,
          })
          if (cancelled) return
          setState({ status: 'ready', data: { sheet }, error: null })
          return
        }

        if (info.kind === MODULE_FILE_KIND.SPREADSHEET) {
          const sheet = await readXlsxSheet(info.url)
          if (cancelled) return
          setState({ status: 'ready', data: { sheet }, error: null })
          return
        }

        /*
         * PDF and images need no loading at all - the browser renders them from
         * the URL - so they go straight to ready and are handed the URL by the
         * renderers below.
         */
        setState({ status: 'ready', data: null, error: null })
      } catch (error) {
        if (cancelled) return
        setState({
          status: 'failed',
          data: null,
          error: error instanceof PreviewUnavailable ? error.message : 'This file could not be opened here.',
        })
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [info.url, info.kind, info.extension, info.previewable])

  /* ------------------------------------------------------- not previewable */
  if (!info.previewable) {
    return (
      <div className="viewer viewer--none">
        <span className="viewer__icon" aria-hidden="true">
          <Icon name="fileText" size={26} />
        </span>
        <p className="viewer__reason">{unsupportedReason(info)}</p>
        <a className="btn btn--primary" href={info.url} download={info.name} rel="noopener noreferrer">
          <Icon name="arrowDown" size={15} />
          Download {info.name}
        </a>
      </div>
    )
  }

  /* ---------------------------------------------------------- browser-native */
  if (info.kind === MODULE_FILE_KIND.PDF) {
    return (
      <div className="viewer">
        {/*
          The browser's own PDF viewer, in an <object> so the page keeps its own
          frame and its own Download button. Browsers without a built-in viewer
          render the <object>'s fallback children instead of nothing at all, so
          there is no state in which the page is blank here.
        */}
        <object className="viewer__pdf" data={info.url} type="application/pdf" aria-label={info.name}>
          <div className="viewer viewer--none">
            <p className="viewer__reason">
              This browser does not have a built-in PDF viewer, so the document cannot be shown
              here.
            </p>
            <a className="btn btn--primary" href={info.url} download={info.name} rel="noopener noreferrer">
              <Icon name="arrowDown" size={15} />
              Download {info.name}
            </a>
          </div>
        </object>
      </div>
    )
  }

  if (info.kind === MODULE_FILE_KIND.IMAGE) {
    return (
      <div className="viewer">
        {/* Linked rather than embedded: the image itself is the content of this
            page, and an anchor gives a long-press save without extra markup. */}
        <a href={info.url} target="_blank" rel="noopener noreferrer" className="viewer__image-link">
          <img className="viewer__image" src={info.url} alt={info.name} loading="lazy" />
        </a>
      </div>
    )
  }

  /* --------------------------------------------------------------- our loaders */
  if (state.status === 'loading') {
    return (
      <div className="viewer" aria-busy="true" aria-live="polite">
        <span className="visually-hidden">Loading {info.name}</span>
        <div className="skeleton" style={{ height: 240, borderRadius: 'var(--r-lg)' }} aria-hidden="true" />
      </div>
    )
  }

  if (state.status === 'failed') {
    return (
      <div className="viewer viewer--none">
        <span className="viewer__icon" aria-hidden="true">
          <Icon name="alert" size={26} />
        </span>
        <p className="viewer__reason">{state.error}</p>
        <a className="btn btn--primary" href={info.url} download={info.name} rel="noopener noreferrer">
          <Icon name="arrowDown" size={15} />
          Download {info.name}
        </a>
      </div>
    )
  }

  if (state.status === 'unsupported') return null

  if (info.kind === MODULE_FILE_KIND.TEXT || info.kind === MODULE_FILE_KIND.CODE) {
    return (
      <div className="viewer">
        <pre className="viewer__text mono">{state.data?.text ?? ''}</pre>
      </div>
    )
  }

  if (info.kind === MODULE_FILE_KIND.NOTEBOOK) {
    return (
      <div className="viewer">
        <NotebookView notebook={state.data?.notebook} file={info} />
      </div>
    )
  }

  /* A delimited file or a workbook's first sheet. Both render as one table. */
  return (
    <div className="viewer">
      <SheetTable sheet={state.data?.sheet} file={info} />
    </div>
  )
}

/**
 * A parsed sheet as a scrollable table.
 *
 * It reuses the existing `rich__table` treatment rather than introducing a second
 * table style, so a previewed spreadsheet looks like every other table on the site.
 * `.rich__table-wrap` is the horizontal scroll container, which is what stops a
 * wide sheet from widening the page.
 *
 * The header row is a real `<th scope="col">`, so the table is navigable rather
 * than a grid of boxes, and the limits of the preview go in a `<caption>` - stated
 * rather than left for the reader to discover. A table that silently stops is a lie
 * about the file's contents.
 */
function SheetTable({ sheet, file }) {
  if (!sheet || (!sheet.header?.length && !sheet.rows?.length)) {
    return <p className="viewer__reason">This file has no rows to show.</p>
  }

  return (
    <div className="rich__table-wrap">
      <table className="rich__table">
        <caption className="viewer__caption">
          Showing {sheet.rows.length} {sheet.rows.length === 1 ? 'row' : 'rows'} of{' '}
          {file.label.toLowerCase()}.
          {sheet.truncated ? ' This file is longer, so the preview stops early.' : ''}
          {file.kind === MODULE_FILE_KIND.SPREADSHEET
            ? ' Formulas, formatting, dates and any further sheets are shown as stored in the first worksheet only.'
            : ''}
        </caption>

        <thead>
          <tr>
            {sheet.header.map((heading, index) => (
              <th key={index} scope="col">
                {heading || `Column ${index + 1}`}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {sheet.rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((value, columnIndex) => (
                <td key={columnIndex}>{value}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * A notebook as readable cells.
 *
 * A .ipynb is JSON, not a document format the browser can render, so the honest
 * preview is the cells themselves: markdown as written, code as written, and the
 * plain-text part of each output. Images and rich MIME output are deliberately
 * not rendered - they would need a second renderer and could execute content the
 * uploader embedded. The caption says so rather than leaving a gap.
 *
 * The cell count is capped because a notebook is a sequence of small documents
 * and a very long one would otherwise become one enormous page.
 */
const MAX_NOTEBOOK_CELLS = 120

function readNotebook(text) {
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new PreviewUnavailable('This file is not readable as a Jupyter notebook.')
  }

  const rawCells = Array.isArray(parsed?.cells) ? parsed.cells : []
  if (!rawCells.length) {
    throw new PreviewUnavailable('This notebook has no cells to show.')
  }

  const cells = rawCells
    .slice(0, MAX_NOTEBOOK_CELLS)
    .map((cell, index) => {
      const kind =
        cell?.cell_type === 'markdown' ? 'Markdown' : cell?.cell_type === 'code' ? 'Code' : 'Raw'
      const outputs = (Array.isArray(cell?.outputs) ? cell.outputs : [])
        .map(notebookOutputText)
        .filter(Boolean)

      return {
        index: index + 1,
        kind,
        source: textOf(cell?.source),
        outputs,
      }
    })
    .filter((cell) => cell.source || cell.outputs.length)

  if (!cells.length) {
    throw new PreviewUnavailable('This notebook has no text cells to show here.')
  }

  return { cells, truncated: rawCells.length > MAX_NOTEBOOK_CELLS }
}

/** Joins a notebook's source array, which is how the format stores line breaks. */
function textOf(value) {
  if (Array.isArray(value)) return value.join('')
  return typeof value === 'string' ? value : ''
}

/** The plain-text part of one notebook output, or an error summary. */
function notebookOutputText(output) {
  if (!output) return ''
  if (output.output_type === 'error') {
    return [output.ename, output.evalue].filter(Boolean).join(': ')
  }

  const direct = textOf(output.text)
  if (direct) return direct

  const plain = output.data?.['text/plain']
  return textOf(plain)
}

function NotebookView({ notebook, file }) {
  if (!notebook?.cells?.length) {
    return <p className="viewer__reason">This notebook has nothing to show.</p>
  }

  return (
    <div className="notebook">
      <p className="viewer__caption">
        Showing the cells of {file.label.toLowerCase()} in order. Code is shown as it was
        written, never run; images and rich output are not displayed here.
      </p>

      {notebook.cells.map((cell) => (
        <section className="notebook__cell" key={cell.index} aria-label={`Cell ${cell.index}: ${cell.kind}`}>
          <div className="notebook__head">
            <span className="notebook__kind">{cell.kind}</span>
            <span className="viewer__caption">Cell {cell.index}</span>
          </div>

          {cell.source && <pre className="notebook__source mono">{cell.source}</pre>}

          {cell.outputs.map((output, index) => (
            <pre className="notebook__output mono" key={index}>
              {output}
            </pre>
          ))}
        </section>
      ))}

      {notebook.truncated && (
        <p className="viewer__caption">
          This notebook has more cells than this page shows. Download it to read the rest.
        </p>
      )}
    </div>
  )
}

/**
 * Fetches a text file and caps it.
 *
 * The cap is enforced before decoding a huge file into a string, so a 200 MB log
 * cannot be pulled into memory just to be truncated afterwards.
 */
async function fetchText(url) {
  const response = await fetch(url)
  if (!response.ok) throw new PreviewUnavailable(`The file could not be downloaded (HTTP ${response.status}).`)

  const declared = Number(response.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > MAX_TEXT_CHARACTERS * 4) {
    throw new PreviewUnavailable('This file is too large to show as text on the page.')
  }

  const buffer = await response.arrayBuffer()
  if (buffer.byteLength > MAX_TEXT_CHARACTERS * 4) {
    throw new PreviewUnavailable('This file is too large to show as text on the page.')
  }

  const text = new TextDecoder().decode(buffer.slice(0, MAX_TEXT_CHARACTERS))
  return text
}