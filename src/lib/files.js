/**
 * The shape of an uploaded file, and of a list of them.
 *
 * This lives in `lib` rather than in the store because the shape is needed in two
 * places that must agree exactly:
 *
 *   - `store/contentStore.js`, which writes the stored document;
 *   - `data/experiments.js`, which derives what the views read.
 *
 * Having one definition is what stops a file looking like it has a filename in
 * the editor and an empty box in the page. Neither module imports the other:
 * contentStore already depends on experiments, so the shared rule cannot live in
 * either of them without a cycle.
 *
 * A file is `{ url, name, size, path }`:
 *
 *   url   the public bucket URL it is served from
 *   name  the name the uploader's file actually had - never invented
 *   size  bytes, when known
 *   path  the bucket key, kept so the object can be removed again later
 *
 * Only `url` is required, because only `url` is needed to download it.
 */

/**
 * One uploaded file, or null when there is nothing usable.
 *
 * @param {unknown} value
 * @returns {{url: string, name: string, size: number|null, path: string|null}|null}
 */
export function normaliseFile(value) {
  if (!value || typeof value !== 'object') return null

  const url = typeof value.url === 'string' ? value.url.trim() : ''
  if (!url) return null

  return {
    url,
    /* Preserved from the uploaded file, so a download shows its real name. */
    name: value.name || fileNameFromUrl(url),
    size: Number.isFinite(value.size) ? value.size : null,
    path: value.path ?? null,
  }
}

/**
 * A list of uploaded files. Any number of them, including none.
 *
 * There is deliberately NO upper limit: the requirement is "any number of
 * datasets", and a cap would silently drop a file someone believed they had
 * uploaded.
 *
 * Two stored shapes are accepted so nothing is lost on the way in:
 *
 *   - an array, which is the current shape;
 *   - a single object, which is what a record written before lists existed holds.
 *     It becomes a one-item list rather than being discarded.
 *
 * Entries with no URL cannot be downloaded, so they are dropped, and the same
 * object appearing twice collapses to one entry - re-adding a file is not a
 * second dataset. Everything else is preserved exactly.
 *
 * @param {unknown} value
 * @returns {Array<{url: string, name: string, size: number|null, path: string|null}>}
 */
export function normaliseFileList(value) {
  if (!value) return []

  /* The older single-file shape: wrapped, never dropped. */
  const raw = Array.isArray(value) ? value : [value]
  const seen = new Set()
  const files = []

  for (const entry of raw) {
    const file = normaliseFile(entry)
    if (!file) continue
    /* The bucket key is the stable identity; fall back to the URL. */
    const key = file.path || file.url
    if (seen.has(key)) continue
    seen.add(key)
    files.push(file)
  }

  return files
}

/** The last meaningful path segment of a URL, used when no name was recorded. */
function fileNameFromUrl(url) {
  const clean = String(url).split(/[?#]/)[0]
  try {
    return decodeURIComponent(clean.split('/').pop() || 'download')
  } catch {
    /* A malformed escape sequence must not break a whole record. */
    return clean.split('/').pop() || 'download'
  }
}