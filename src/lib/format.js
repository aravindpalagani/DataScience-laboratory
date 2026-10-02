/** Small text helpers shared by the views. */

/**
 * Escapes the five HTML-significant characters.
 * Used before any search term is wrapped in a <mark>, so an experiment title
 * can never inject markup into the page.
 */
export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Splits a query on whitespace and wraps each term in a <mark>. */
export function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Wraps every occurrence of each search term in <mark>.
 * The result is safe HTML: the text is escaped first, then only our own tags
 * are added, so experiment names can never inject markup.
 */
export function highlightTerms(text, terms = []) {
  const clean = terms.filter(Boolean)
  if (!clean.length) return escapeHtml(text)

  let output = escapeHtml(text)
  for (const term of clean) {
    const pattern = new RegExp(`(${escapeRegExp(escapeHtml(term))})`, 'gi')
    output = output.replace(pattern, '\u0000$1\u0001')
  }
  // The null-byte sentinels keep the markers from being re-matched by a later term.
  return output.replace(/\u0000/g, '<mark>').replace(/\u0001/g, '</mark>')
}

/** "1,240" */
export function formatNumber(value) {
  return new Intl.NumberFormat('en-IN').format(value)
}

/** Strips the protocol so a URL reads cleanly inside a fixed-width link row. */
export function displayUrl(url) {
  return String(url).replace(/^https?:\/\//, '')
}

/** Validates a YouTube ID shape so placeholder text never hits the network. */
export function isValidYouTubeId(id) {
  return typeof id === 'string' && /^[\w-]{11}$/.test(id)
}
