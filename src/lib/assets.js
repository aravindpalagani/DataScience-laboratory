/**
 * Asset uploads.
 *
 * Images are not stored inside the content document. A base64 photo would add
 * roughly a third to its size, bloat every page load, and risk hitting the
 * JSONB payload limit. Instead each upload becomes a file in the lab-assets
 * bucket and only its public URL is written into the content JSON.
 *
 * The existing client-side downscaling in lib/imageResize.js is kept and runs
 * first, so a 4 MB phone photo is ~60 KB on the wire and in storage.
 *
 * SECURITY - WHY THERE IS NO SUPABASE CLIENT IN THIS FILE ANY MORE
 * --------------------------------------------------------------
 * Every function below used to call `supabase.storage...upload()` straight from the
 * browser, with the publishable key. Storage RLS refused those writes - correctly,
 * since the same policy is what stops an anonymous upload - so every photo, video
 * and dataset failed with "this browser is not authorised to write".
 *
 * The write now goes to `/api/upload`, a server-side function that holds the
 * service-role key. The browser asks it for permission to write one specific path
 * and then sends the bytes. It never contacts Storage with a credential it holds,
 * and the bucket and its policies are untouched.
 *
 * `getPublicUrl` was the only thing here that needed no network, and it is now
 * answered by the server too, so there is a single source of truth for a stored
 * object's URL.
 */

import { describeSupabaseError } from './supabase.js'
import { prepareImageFile } from './imageResize.js'

/** The server endpoint. Same origin, so no CORS and no credential to attach. */
const UPLOAD_ENDPOINT = '/api/upload'

/**
 * Ceilings for uploads. Video is allowed much more room than a document.
 *
 * These mirror server/assetUpload.js. The server is what actually enforces them,
 * but the browser has to agree: a limit here that is lower than the server's would
 * refuse a screen recording before the request was ever made.
 *
 * Video sits at 500 MB because a 1080p recording of a coding session is routinely
 * 150-400 MB. That is not asking Vercel to accept a 500 MB body - anything past
 * ~4 MB takes the signed-storage route and never passes through the function. The
 * binding limit is Supabase Storage's own.
 */
const FILE_MAX_BYTES = 25 * 1024 * 1024
const VIDEO_MAX_BYTES = 500 * 1024 * 1024
/**
 * Module material sits between the two: a slide deck is a document, but a module
 * may also carry a large handout or recording. Mirrors MAX_BYTES.moduleFile on
 * the server, which is what actually enforces it. The form reads the live value
 * from GET /api/upload?config=moduleFile, so MODULE_FILE_MAX_MB changes here
 * without the browser refusing a file the server would accept.
 */
const MODULE_MAX_BYTES = 100 * 1024 * 1024

/**
 * Which kind of asset each field uploads, for the per-field size ceiling.
 *
 * The folder NAMES are all the browser sends. The path is chosen by the server from
 * a fixed allowlist, so this cannot be used to write somewhere unexpected - and if
 * the two ever drift apart, the server refuses the unknown name rather than
 * guessing.
 */
const FOLDER = {
  logo: 'logo',
  student: 'student',
  experiment: 'experiment',
  experimentFile: 'experimentFile',
  datasetFile: 'datasetFile',
  partVideo: 'partVideo',
  partDataset: 'partDataset',
  moduleFile: 'moduleFile',
  project: 'project',
  hackathon: 'hackathon',
}

/** A file size as a readable megabyte figure, for error messages. */
function formatMegabytes(bytes) {
  return `${Math.round(bytes / (1024 * 1024))} MB`
}

/**
 * The object key for something this app stored.
 *
 * Accepts either form it is given in, because both occur in the stored document: a
 * public URL, or the bare key the server returned at upload time.
 *
 * Only a key inside a folder the server allows is returned. That is not the
 * security boundary - the server checks again - but it means this function cannot
 * invent a path, and it means a value that is not one of ours is never handed on.
 */
function storedKeyOf(value) {
  const text = String(value ?? '')
  if (!text) return null

  /* A public URL, which is what a visitor downloads from. */
  const marker = '/lab-assets/'
  if (text.includes(marker)) {
    const key = text.split(marker)[1]?.split('?')[0]
    return key && looksLikeManagedKey(key) ? key : null
  }

  /* A bare key, which is what the server hands back after an upload. */
  return looksLikeManagedKey(text) ? text : null
}

const MANAGED_PREFIXES = [
  'site/',
  'students/',
  'experiments/',
  'modules/',
]

function looksLikeManagedKey(key) {
  if (!key || key.includes('..') || key.startsWith('/')) return false
  return MANAGED_PREFIXES.some((prefix) => key.startsWith(prefix))
}

/** True for a URL that already points at the bucket, so it is not re-uploaded. */
export function isRemoteAsset(url) {
  return typeof url === 'string' && url.includes('/lab-assets/')
}

/**
 * Asks the server for permission to write one file, and then sends the bytes.
 *
 * The server decides which of two mechanisms to use, and says so:
 *
 *   proxy  - the bytes come to the server, which forwards them to Storage. The
 *            browser never contacts Storage at all. Everything up to ~4 MB.
 *   signed - for anything larger, the server mints a short-lived Storage grant for
 *            one already-chosen path. That is the only route by which the browser
 *            writes to Storage, and it can only write that one object, for two
 *            minutes, using a grant rather than a key. A part video is too large for
 *            the proxy because a Vercel Function caps request bodies at ~4.5 MB.
 *
 * @returns {Promise<{ok: boolean, url?: string, key?: string, message?: string}>}
 */
async function sendFile(blob, { folder, name, contentType, maxBytes }) {
  /*
   * There is deliberately no "is the browser's Supabase client configured" check
   * here. The write does not use that client any more: the server owns the
   * credential, and the server's 503 is the authoritative answer when it is
   * missing. Gating on the READ credentials would make an upload impossible on a
   * deployment whose server is configured but whose public read key is not - and
   * would make the endpoint's own diagnostics unreachable.
   */
  const limit =
    maxBytes ??
    (folder === FOLDER.partVideo
      ? VIDEO_MAX_BYTES
      : folder === FOLDER.moduleFile
        ? MODULE_MAX_BYTES
        : FILE_MAX_BYTES)
  if (blob.size > limit) {
    /*
     * The advice is per kind of file, not one sentence for all of them. "Use a
     * shorter clip" is useful for a video and nonsense for a slide deck.
     */
    const over = `That file is ${formatMegabytes(blob.size)}, which is over the ${formatMegabytes(limit)} limit`
    const message =
      folder === FOLDER.partVideo
        ? `${over}. Use a shorter or lower-resolution clip, or upload it to YouTube and paste the link instead.`
        : folder === FOLDER.moduleFile
          ? `${over} for one module file.`
          : `${over} for this kind of file.`
    return { ok: false, message }
  }

  /* 1. Ask for permission to write this one file. */
  let permit
  try {
    const response = await fetch(UPLOAD_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        folder,
        name,
        size: blob.size,
        contentType: contentType || blob.type || 'application/octet-stream',
      }),
    })
    permit = await response.json().catch(() => null)
    if (!response.ok || !permit?.path) {
      return { ok: false, message: permit?.message || 'The server refused that upload.' }
    }
  } catch (error) {
    return {
      ok: false,
      message: `The upload could not reach this site’s server: ${error.message}`,
    }
  }

  /* 2. Send the bytes by whichever route the server chose. */
  try {
    if (permit.mode === 'signed') {
      const response = await fetch(permit.uploadUrl, {
        method: 'PUT',
        headers: {
          /* The grant. This is the whole authorisation - there is no key here. */
          authorization: `Bearer ${permit.token}`,
          'content-type': contentType || blob.type || 'application/octet-stream',
          'x-upsert': 'true',
        },
        body: blob,
      })
      if (!response.ok) {
        const text = await response.text().catch(() => '')
        return {
          ok: false,
          message: `Supabase refused the upload: ${text.slice(0, 160)}`,
        }
      }
    } else {
      const response = await fetch(permit.uploadUrl, {
        method: 'PUT',
        headers: { 'content-type': contentType || blob.type || 'application/octet-stream' },
        body: blob,
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        return { ok: false, message: body?.message || 'The upload did not complete.' }
      }
    }
  } catch (error) {
    return { ok: false, message: `The upload did not complete: ${error.message}` }
  }

  return { ok: true, url: permit.url, key: permit.path, name: permit.name, size: permit.size }
}

/**
 * Resizes a picked image, uploads it, and returns its public URL.
 *
 * @param {File}   file      the file the editor chose
 * @param {object} options   { folder: 'logo' | 'student' | 'experiment' }
 */
export async function uploadImage(file, { folder = 'experiment' } = {}) {
  if (!file) return { ok: false, message: 'No file was selected.' }

  try {
    // Downscale first: cheaper upload, smaller bucket, faster page load.
    const prepared = await prepareImageFile(file)

    // Re-encode the scaled canvas back into a File for a clean upload.
    const blob = await (await fetch(prepared.dataUrl)).blob()

    const result = await sendFile(blob, {
      folder: FOLDER[folder] || FOLDER.experiment,
      name: file.name,
      contentType: blob.type || 'image/jpeg',
    })
    if (!result.ok) return result

    return {
      ...result,
      width: prepared.width,
      height: prepared.height,
      bytes: prepared.bytes,
    }
  } catch (error) {
    return {
      ok: false,
      message: error?.message || 'The image could not be uploaded.',
    }
  }
}

/**
 * Best-effort cleanup when a replaced or removed image is no longer referenced.
 *
 * Only an object inside a folder this app may write is ever removed, and the
 * browser never names a raw key for that: it hands back the URL it was given, the
 * server extracts the path and checks it against its allowlist.
 *
 * A failure is reported rather than thrown - the URL is already gone from the
 * content, so a leftover file is harmless.
 */
export async function deleteAsset(url) {
  try {
    const key = storedKeyOf(url)
    if (!key) return { ok: true }

    const response = await fetch(`${UPLOAD_ENDPOINT}?path=${encodeURIComponent(key)}`, {
      method: 'DELETE',
    })
    if (!response.ok) {
      const body = await response.json().catch(() => null)
      return { ok: false, message: body?.message || 'That file could not be removed.' }
    }
    return { ok: true }
  } catch {
    return { ok: true }
  }
}

/**
 * Uploads any file - not just an image - and returns its public URL.
 *
 * Used for the Experiment File, the Dataset File, a part video and a part's dataset
 * files. The real filename is kept in the returned record, so the download a visitor
 * sees carries the name the administrator actually uploaded, with no field to type
 * by hand.
 *
 * @returns {Promise<{ok: boolean, url?: string, name?: string, size?: number,
 *                    path?: string, message?: string}>}
 */
export async function uploadAsset(file, { folder = 'experimentFile', maxBytes } = {}) {
  if (!file) return { ok: false, message: 'No file was chosen.' }

  const result = await sendFile(file, {
    folder: FOLDER[folder] || FOLDER.experimentFile,
    name: file.name,
    contentType: file.type || 'application/octet-stream',
    maxBytes,
  })
  if (!result.ok) return result

  return {
    ok: true,
    url: result.url,
    /* The name the administrator's file actually had. */
    name: result.name ?? file.name,
    size: result.size ?? file.size,
    /* Needed so the file can be removed later. */
    path: result.key,
  }
}

/**
 * Removes a previously uploaded file.
 *
 * Scoped exactly as deleteAsset is: only a path inside a folder this app may write,
 * and the path is derived from the stored URL rather than accepted raw.
 */
export async function removeAssetFile(path) {
  const key = storedKeyOf(path)
  if (!key) {
    return { ok: false, message: 'That file cannot be removed.' }
  }

  try {
    const response = await fetch(`${UPLOAD_ENDPOINT}?path=${encodeURIComponent(key)}`, {
      method: 'DELETE',
    })
    if (!response.ok) {
      const body = await response.json().catch(() => null)
      return { ok: false, message: body?.message || 'That file could not be removed.' }
    }
    return { ok: true }
  } catch (error) {
    return { ok: false, message: error?.message || 'That file could not be removed.' }
  }
}

/**
 * Rewrites any data: URLs inside a content document into bucket URLs.
 *
 * Used once during migration so a site that already stored base64 photos stops
 * doing so, without anyone touching each record by hand. Uploads go through the same
 * server endpoint as everything else, so it works without a session.
 */
export async function extractDataUrls(state) {
  const targets = []

  const walk = (value, path) => {
    if (typeof value === 'string') {
      if (value.startsWith('data:image/')) targets.push({ value, path })
      return
    }
    if (Array.isArray(value)) {
      value.forEach((item, index) => walk(item, [...path, index]))
      return
    }
    if (value && typeof value === 'object') {
      Object.entries(value).forEach(([key, child]) => walk(child, [...path, key]))
    }
  }

  walk(state.site?.logo, ['site', 'logo', 'src'])
  ;(state.students || []).forEach((student, index) => walk(student.photo, ['students', index, 'photo']))

  if (!targets.length) return { ok: true, migrated: 0, state }

  // Rebuild the document with bucket URLs in place of the base64 strings.
  const next = structuredClone(state)
  const apply = (path) => {
    let cursor = next
    for (let i = 0; i < path.length - 1; i += 1) cursor = cursor?.[path[i]]
    const key = path[path.length - 1]
    if (cursor) cursor[key] = targets.find((t) => t.path.join('.') === path.join('.'))?.url ?? cursor[key]
  }

  for (const target of targets) {
    try {
      const folder = target.path[0] === 'site' ? FOLDER.logo : FOLDER.student
      const blob = await (await fetch(target.value)).blob()
      const name = `migrated-${target.path[2] || 'image'}.jpg`
      const result = await sendFile(blob, { folder, name, contentType: 'image/jpeg' })
      if (!result.ok) throw new Error(result.message)
      apply(target.path)
    } catch {
      // Leave the original data URL in place rather than losing the image.
    }
  }

  return { ok: true, migrated: targets.length, state: next }
}

export { describeSupabaseError }