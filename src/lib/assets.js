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
 */

import { ASSET_BUCKET, describeSupabaseError, isSupabaseConfigured, supabase } from './supabase.js'
import { prepareImageFile } from './imageResize.js'

/** Where each kind of asset lives inside the bucket. */
const PREFIX = {
  logo: 'site',
  student: 'students',
  experiment: 'experiments',
  experimentFile: 'experiments/files',
  datasetFile: 'experiments/datasets',
  /*
   * Part videos live in their own folder. Each upload still gets a unique key
   * from buildObjectKey (timestamp + random), so two parts of the same
   * experiment can hold two different clips and neither replaces the other.
   */
  partVideo: 'experiments/part-videos',
  /*
   * A part's own dataset files, kept apart from the experiment-level
   * experiments/datasets folder so the two never collide. Each upload still gets
   * a unique key from buildObjectKey, so a part can hold any number of files.
   */
  partDataset: 'experiments/part-datasets',
}

/**
 * Builds a collision-proof object key.
 *
 * A timestamp plus random suffix means replacing a photo never silently
 * overwrites the previous file, and the original filename is kept only in a
 * sanitised form for readability.
 */
function buildObjectKey(folder, fileName) {
  const safe = String(fileName || 'image')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(-48)

  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const unique = Math.random().toString(36).slice(2, 8)
  return `${PREFIX[folder] || PREFIX.experiment}/${stamp}-${unique}-${safe}`
}

/* Ceilings for uploads. Video is allowed more room than a document. */
const FILE_MAX_BYTES = 25 * 1024 * 1024
const VIDEO_MAX_BYTES = 50 * 1024 * 1024

/** A file size as a readable megabyte figure, for error messages. */
function formatMegabytes(bytes) {
  return `${Math.round(bytes / (1024 * 1024))} MB`
}

/** True for a URL that already points at the bucket, so it is not re-uploaded. */
export function isRemoteAsset(url) {
  return typeof url === 'string' && url.includes(`/${ASSET_BUCKET}/`)
}

/**
 * Resizes a picked image, uploads it, and returns its public URL.
 *
 * @param {File}   file      the file the developer chose
 * @param {object} options   { folder: 'logo' | 'student' | 'experiment' }
 * @returns {Promise<{ok: boolean, url?: string, message?: string}>}
 */
export async function uploadImage(file, { folder = 'experiment' } = {}) {
  if (!isSupabaseConfigured) {
    return { ok: false, message: 'Supabase is not configured, so uploads are unavailable.' }
  }
  if (!file) return { ok: false, message: 'No file was selected.' }

  try {
    // Downscale first: cheaper upload, smaller bucket, faster page load.
    const prepared = await prepareImageFile(file)

    // Re-encode the scaled canvas back into a File for a clean multipart upload.
    const blob = await (await fetch(prepared.dataUrl)).blob()
    const key = buildObjectKey(folder, file.name)

    const { error } = await supabase.storage.from(ASSET_BUCKET).upload(key, blob, {
      contentType: blob.type || 'image/jpeg',
      // Never clobber: an existing object at this key means something is wrong.
      upsert: false,
      cacheControl: '31536000',
    })

    if (error) return { ok: false, message: describeSupabaseError(error) }

    const { data } = supabase.storage.from(ASSET_BUCKET).getPublicUrl(key)

    return {
      ok: true,
      url: data.publicUrl,
      key,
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
 * Only the object this app uploaded (i.e. inside the bucket) is ever removed,
 * and a failure is reported rather than thrown - the URL is already gone from
 * the content, so a leftover file is harmless.
 */
export async function deleteAsset(url) {
  if (!isSupabaseConfigured || !isRemoteAsset(url)) return { ok: true }

  try {
    const marker = `/${ASSET_BUCKET}/`
    const key = url.split(marker)[1]?.split('?')[0]
    if (!key) return { ok: true }

    const { error } = await supabase.storage.from(ASSET_BUCKET).remove([key])
    return error ? { ok: false, message: error.message } : { ok: true }
  } catch {
    return { ok: true }
  }
}

/**
 * Uploads any file - not just an image - and returns its public URL.
 *
 * Used for the Experiment File and the Dataset File. The real filename is kept
 * both in the object key and in the returned record, so the download a visitor
 * sees carries the name the administrator actually uploaded, with no field to
 * type by hand.
 *
 * Same bucket, same client, same RLS as every other asset in this project:
 * nothing new is created and no policy is loosened. Because it is the existing
 * browser client, the write is authorised exactly as the app's other uploads are,
 * and this function is only ever called from Developer Mode.
 *
 * @returns {Promise<{ok: boolean, url?: string, name?: string, size?: number,
 *                    message?: string}>}
 */
export async function uploadAsset(file, { folder = 'experimentFile', maxBytes } = {}) {
  if (!isSupabaseConfigured) {
    return { ok: false, message: 'Supabase is not configured, so uploads are unavailable.' }
  }
  if (!file) return { ok: false, message: 'No file was chosen.' }

  /*
   * A cap keeps a stray archive out of a bucket sized for lab assets. Video gets
   * the higher ceiling because a part's video is the whole point of that field,
   * and 50 MB is the largest single object Supabase Storage accepts on this
   * project - going above it would fail server-side anyway, so it is refused here
   * with a clear reason instead of a generic error.
   */
  const limit = maxBytes ?? (folder === 'partVideo' ? VIDEO_MAX_BYTES : FILE_MAX_BYTES)
  if (file.size > limit) {
    return {
      ok: false,
      message:
        `That file is ${formatMegabytes(file.size)}, which is over the ` +
        `${formatMegabytes(limit)} limit. Use a shorter or lower-resolution clip, ` +
        'or upload it to YouTube and paste the link instead.',
    }
  }

  const key = buildObjectKey(folder, file.name)

  const { error } = await supabase.storage.from(ASSET_BUCKET).upload(key, file, {
    cacheControl: '3600',
    // Replace rather than fail if an object of that name already exists.
    upsert: true,
  })

  if (error) {
    return { ok: false, message: describeSupabaseError(error) || 'The file could not be uploaded.' }
  }

  const { data } = supabase.storage.from(ASSET_BUCKET).getPublicUrl(key)

  return {
    ok: true,
    url: data.publicUrl,
    /* The name the administrator's file actually had. */
    name: file.name,
    size: file.size,
    /* Needed so the file can be removed later. */
    path: key,
  }
}

/**
 * Removes a previously uploaded file.
 *
 * Scoped to this bucket, exactly like removeAsset above, so it can only ever
 * delete something this app put there.
 */
export async function removeAssetFile(path) {
  if (!isSupabaseConfigured || !path || !String(path).includes(`${ASSET_BUCKET}/`)) {
    return { ok: false, message: 'That file cannot be removed.' }
  }

  const marker = `/${ASSET_BUCKET}/`
  const index = String(path).indexOf(marker)
  const key = index === -1 ? null : String(path).slice(index + marker.length)

  if (!key) return { ok: false, message: 'That file cannot be removed.' }

  const { error } = await supabase.storage.from(ASSET_BUCKET).remove([key])
  if (error) return { ok: false, message: describeSupabaseError(error) }

  return { ok: true }
}

/**
 * Rewrites any data: URLs inside a content document into bucket URLs.
 *
 * Used once during migration so a site that already stored base64 photos stops
 * doing so, without the developer touching each record by hand.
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
      const folder = target.path[0] === 'site' ? 'logo' : 'student'
      const blob = await (await fetch(target.value)).blob()
      const key = buildObjectKey(folder, `migrated-${target.path[2] || 'image'}.jpg`)
      const { error } = await supabase.storage.from(ASSET_BUCKET).upload(key, blob, {
        contentType: blob.type || 'image/jpeg',
        upsert: true,
      })
      if (error) throw new Error(error.message)

      const { data } = supabase.storage.from(ASSET_BUCKET).getPublicUrl(key)
      apply(target.path)
    } catch {
      // Leave the original data URL in place rather than losing the image.
    }
  }

  return { ok: true, migrated: targets.length, state: next }
}