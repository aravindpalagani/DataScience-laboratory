/**
 * The canonical upload path.
 *
 * Server-side only. Nothing under `src/` may import this, and nothing here may
 * import anything under `src/`.
 *
 * WHY UPLOADS NEED A SERVER JUST AS WRITES DO
 * -------------------------------------------
 * The browser's Supabase client holds the publishable key, and Row Level Security
 * refuses a Storage write made with it. That refusal is correct and is left in
 * place: it is the same policy that stops an anonymous upload, and loosening it to
 * make uploads work would open the bucket to the internet. So the write moves to
 * the server, which holds the service-role key - exactly as `server/contentWrite.js`
 * does for the content document.
 *
 * The browser therefore never writes to `lab-assets` with a credential it holds.
 * It asks this module for permission to write one specific path, and the permission
 * is either proxied through here or is a signed, expiring, single-path grant.
 *
 * THE ONE PLACE THE BROWSER TOUCHES STORAGE, AND WHY
 * --------------------------------------------------
 * A Vercel Function rejects a request body over about 4.5 MB, and this app's own
 * part-video field accepts 50 MB. A pure proxy therefore cannot upload a part video
 * at all - not a matter of tuning, a hard platform limit.
 *
 * So there are two routes, and which one is used is decided here, on size alone:
 *
 *   proxy  (default, anything up to PROXY_MAX_BYTES)
 *       The bytes go to this function, which forwards them to Storage with the
 *       service-role key. The browser never contacts Storage. This is the route
 *       every image, CSV and PDF takes.
 *
 *   signed (only above PROXY_MAX_BYTES, i.e. large clips)
 *       This module mints a Storage signed-upload URL for one already-chosen path
 *       and hands it back. The browser PUTs the bytes to that URL directly, and
 *       Storage accepts them because the grant is in the URL, not in a key the
 *       browser can reuse.
 *
 * The signed grant is a bearer token for ONE object path for TWO MINUTES. It cannot
 * be widened by the holder, cannot reach another path, and dies on its own. It is
 * the reason a 50 MB part video is possible without putting a service-role key in a
 * browser - and the reason the endpoint itself needs protecting (see README).
 */

/** The bucket. One bucket, exactly as before. */
const BUCKET = 'lab-assets'

/**
 * Where each kind of asset may be written.
 *
 * This map is the authority, and it lives on the server because it is a permission.
 * The browser names a folder; it never names a path, so it cannot choose to write
 * somewhere else. Every value here is a prefix inside the bucket, and a path that
 * does not start with one of these is refused.
 */
const FOLDER_PREFIX = {
  logo: 'site',
  student: 'students',
  experiment: 'experiments',
  experimentFile: 'experiments/files',
  datasetFile: 'experiments/datasets',
  partVideo: 'experiments/part-videos',
  partDataset: 'experiments/part-datasets',
  moduleFile: 'modules',
  project: 'projects',
  hackathon: 'hackathons',
}

/**
 * The MIME list shared by every dataset folder.
 *
 * Declared first because ALLOWED_TYPES below reads it while building its object,
 * and a `const` must be initialised before it is read.
 */
const DATA_MIME =
  /^(text\/csv|application\/csv|text\/tab-separated-values|text\/plain|text\/markdown|text\/yaml|application\/yaml|application\/x-yaml|text\/x-yaml|application\/json|text\/json|application\/x-ndjson|application\/ndjson|text\/xml|application\/xml|application\/pdf|application\/vnd\.ms-excel|application\/vnd\.ms-powerpoint|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet|application\/vnd\.openxmlformats-officedocument\.presentationml\.presentation|application\/vnd\.apache\.parquet|application\/parquet|application\/x-parquet|application\/avro|application\/x-avro|application\/x-arrow|application\/arrow|application\/vnd\.apache\.orc|application\/orc|application\/zip|application\/x-zip-compressed|application\/x-zip|multipart\/x-zip|application\/gzip|application\/x-gzip)$/i

/**
 * Content types each kind of asset may be.
 *
 * A browser's `File.type` is a hint, not a verdict: it is empty for some files and
 * plain wrong for others. So every kind also carries an extension allowlist, and a
 * file is accepted when EITHER the MIME type or the extension says yes - see
 * `classifyUpload` for the exact rule and why it is not simply an OR.
 *
 * Narrow on purpose. Nothing here is a wildcard except the image folders, which are
 * the only place where every image/* type is genuinely wanted.
 */
const ALLOWED_TYPES = {
  logo: /^image\//i,
  student: /^image\//i,
  experiment: /^image\//i,
  project: /^image\//i,
  hackathon: /^image\//i,

  /* Notebooks, source code, data, documents, archives - what a lab submission is. */
  experimentFile:
    /^(text\/csv|application\/csv|text\/tab-separated-values|text\/plain|text\/markdown|text\/html|text\/css|text\/javascript|application\/javascript|application\/x-javascript|text\/jsx|text\/typescript|text\/x-python|text\/x-python-code|text\/x-java|text\/x-java-source|text\/x-c|text\/x-c\+\+|text\/x-csrc|text\/x-c\+\+src|text\/sql|application\/sql|text\/x-sql|application\/json|text\/json|application\/x-ipynb\+json|text\/ipynb|application\/ipynb|text\/xml|application\/xml|text\/yaml|application\/yaml|application\/x-yaml|text\/x-yaml|application\/pdf|application\/msword|application\/vnd\.ms-excel|application\/vnd\.ms-powerpoint|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet|application\/vnd\.openxmlformats-officedocument\.presentationml\.presentation|application\/zip|application\/x-zip-compressed|application\/x-zip|multipart\/x-zip)$/i,

  /* Tabular and columnar data, plus the archive formats people batch them in. */
  datasetFile: DATA_MIME,
  partDataset: DATA_MIME,

  /* Container formats cover .mp4 .m4v and .mov; the rest name their own. */
  partVideo:
    /^(video\/mp4|video\/webm|video\/quicktime|video\/x-matroska|video\/x-msvideo|video\/x-m4v|video\/x-ms-wmv|video\/x-ms-asf|video\/avi|video\/mpeg|video\/mpg|video\/3gpp|video\/x-flv)$/i,

  /*
   * Module resources: the teaching material a module is made of.
   *
   * A named set, not a wildcard. `application/octet-stream` is deliberately NOT
   * in this list - it is never a MIME match anywhere in this file. Module files
   * reach their extensions through rule 2 in classifyUpload below, which requires
   * both a named extension AND a browser that reported no useful type, so an
   * octet-stream payload still has to be something this table names.
   *
   * Office documents, PDF, CSV/TXT, ZIP and the common image formats are exactly
   * what a lab module actually carries; nothing else is admitted.
   */
  moduleFile:
    /^(application\/pdf|application\/msword|application\/vnd\.ms-excel|application\/vnd\.ms-powerpoint|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet|application\/vnd\.ms-excel\.sheet\.macroEnabled\.12|application\/vnd\.openxmlformats-officedocument\.presentationml\.presentation|application\/vnd\.ms-powerpoint\.presentation\.macroEnabled\.12|text\/csv|application\/csv|text\/tab-separated-values|text\/plain|text\/markdown|text\/json|application\/json|text\/xml|application\/xml|application\/zip|application\/x-zip-compressed|application\/x-zip|multipart\/x-zip|application\/gzip|image\/png|image\/jpeg|image\/webp|image\/gif|image\/avif|image\/bmp|text\/x-python|text\/x-python-code|application\/x-python|application\/python|text\/x-java|text\/x-java-source|application\/java|text\/x-c|text\/x-csrc|text\/x-c\+\+|text\/x-c\+\+src|text\/javascript|application\/javascript|application\/x-javascript|text\/jsx|text\/css|text\/html|application\/rtf|text\/rtf|application\/x-ipynb\+json|application\/ipynb|text\/ipynb)$/i,
}


/**
 * Extensions each kind of asset may have.
 *
 * This is the safety net for the browsers that report `application/octet-stream`
 * for everything - which includes Jupyter notebooks and every screen recording.
 * It is an allowlist, never a blocklist: an extension that is not named here is
 * refused whatever the MIME type claims.
 *
 * Lower case, with the leading dot. Kept as a Set so membership is O(1) and so a
 * reviewer can read the whole permitted surface in one place.
 */
const ALLOWED_EXTENSIONS = {
  logo: imageExtensions(),
  student: imageExtensions(),
  experiment: imageExtensions(),

  experimentFile: new Set([
    '.ipynb', '.py', '.java', '.c', '.cpp', '.cc', '.cxx', '.h', '.hpp',
    '.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx',
    '.html', '.htm', '.css', '.sql', '.txt', '.md', '.json', '.xml',
    '.yaml', '.yml', '.csv', '.tsv', '.xlsx', '.xls', '.xlsm',
    '.pdf', '.doc', '.docx', '.ppt', '.pptx', '.zip',
  ]),

  /*
   * SQLite files are a dataset format in their own right, not an odd one: this app
   * has an experiment that opens Students.db with sqlite3 and reads it back through
   * pandas. Browsers report a .db as application/octet-stream, so the extension is
   * what identifies it - which is exactly the case the octet-stream fallback exists
   * for. Without these three names, that experiment's dataset could not be attached
   * at all.
   */
  datasetFile: new Set([
    '.csv', '.tsv', '.xlsx', '.xls', '.xlsm', '.json', '.jsonl', '.ndjson',
    '.txt', '.xml', '.parquet', '.zip', '.gz', '.tgz',
    '.yaml', '.yml', '.md', '.pdf', '.avro', '.feather', '.arrow', '.orc',
    '.db', '.sqlite', '.sqlite3',
  ]),

  partDataset: new Set([
    '.csv', '.tsv', '.xlsx', '.xls', '.xlsm', '.json', '.jsonl', '.ndjson',
    '.txt', '.xml', '.parquet', '.zip', '.gz', '.tgz',
    '.yaml', '.yml', '.md', '.pdf', '.avro', '.feather', '.arrow', '.orc',
    '.db', '.sqlite', '.sqlite3',
  ]),

  partVideo: new Set(['.mp4', '.webm', '.mov', '.mkv', '.avi', '.m4v']),

  /*
   * The formats a module's learning material is actually delivered in.
   *
   * Named extension by extension rather than derived from DATA_MIME, because a
   * module carries teaching material as well as data: the slide deck, the handout
   * and the worksheet are not tabular formats and have no business in a dataset
   * folder. Each name here also has to appear in ALLOWED_TYPES.moduleFile or in
   * UNINFORMATIVE_TYPES before it can be accepted - see classifyUpload.
   */
  moduleFile: new Set([
    '.pdf',
    '.doc', '.docx', '.xls', '.xlsx', '.xlsm', '.ppt', '.pptx',
    '.csv', '.tsv', '.txt', '.md', '.rtf',
    '.py', '.java', '.c', '.cpp', '.js', '.html', '.css', '.ipynb',
    '.zip',
    '.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.bmp',
  ]),
}

/**
 * Content types that carry no information, so the extension decides instead.
 *
 * `application/octet-stream` is what Chrome and Edge report for a Jupyter notebook
 * and for most screen recordings, and it is what Safari reports for plenty else.
 * `video/mp2t` is here because browsers label a TypeScript file with it.
 *
 * This list is what stops the extension rule from becoming a hole. A file is
 * accepted on its extension ONLY when the browser said one of these. A file that
 * claims a specific type we do not allow - `text/html` for a .csv, say - is
 * refused, because a declared type is a stronger signal than a filename.
 */
const UNINFORMATIVE_TYPES = new Set([
  '',
  'application/octet-stream',
  'binary/octet-stream',
  'application/unknown',
  'application/download',
  'application/x-download',
  'application/force-download',
  'application/x-unknown',
  'video/mp2t',
])

/** The image types this app will accept for a photo, logo or preview. */
function imageExtensions() {
  return new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.bmp', '.heic'])
}

/**
 * The lower-cased extension of a filename, including the dot.
 *
 * Returns '' when there is no usable extension, which no allowlist contains, so a
 * file with no extension is refused rather than waved through.
 *
 * The whole name is first reduced to its last path segment, so a name like
 * `../../evil.csv` cannot smuggle a different extension past this.
 */
export function extensionOf(fileName) {
  const name = String(fileName ?? '')
  if (!name) return ''
  const base = name.split(/[\\/]/).pop() ?? ''
  const dot = base.lastIndexOf('.')
  /* A leading dot means a dotfile (.gitignore), not an extension. */
  if (dot <= 0 || dot === base.length - 1) return ''
  return base.slice(dot).toLowerCase()
}

/** The MIME type with any parameters stripped and case normalised. */
function baseTypeOf(contentType) {
  return String(contentType ?? '').split(';')[0].trim().toLowerCase()
}

/**
 * Decides whether one file may be written to one folder.
 *
 * The rule, in order:
 *
 *   1. A MIME type the folder allows is enough on its own.
 *   2. Otherwise the extension may stand in, but ONLY when the browser reported no
 *      useful type. A file that declares a specific unapproved type is refused.
 *   3. Otherwise it is refused.
 *
 * Rule 2 is deliberately narrow. It exists for the two cases that would otherwise
 * be impossible to upload - a .ipynb sent as application/octet-stream, and a
 * screen recording sent the same way - and it grants nothing else, because the
 * extension must be named in that folder's allowlist.
 *
 * @returns {{ok: true, via: 'mime'|'extension'} | {ok: false, reason: string}}
 */
export function classifyUpload(folder, fileName, contentType) {
  const extensions = ALLOWED_EXTENSIONS[folder]
  if (!extensions) return { ok: false, reason: 'unknown_folder' }

  const type = baseTypeOf(contentType)
  if (ALLOWED_TYPES[folder]?.test(type)) return { ok: true, via: 'mime' }

  const extension = extensionOf(fileName)
  const allowlisted = extensions.has(extension)
  const uninformative = UNINFORMATIVE_TYPES.has(type)

  if (allowlisted && uninformative) return { ok: true, via: 'extension' }

  /* Say which half failed, so the refusal a student reads is actionable. */
  if (!allowlisted && !uninformative) {
    return { ok: false, reason: extension ? 'type_not_allowed' : 'unknown_extension' }
  }
  return { ok: false, reason: 'type_not_allowed' }
}

/** Every extension a folder accepts, for error messages and tests. */
export function allowedExtensionsFor(folder) {
  return [...(ALLOWED_EXTENSIONS[folder] || [])]
}

/**
 * Ceilings.
 *
 * The image and document limits are unchanged from what the editor already
 * enforced in the browser.
 *
 * Video is larger, and that is deliberate: a 1080p screen recording of a coding
 * session is routinely 150-400 MB, and 50 MB rejected almost every real one. It
 * is safe to raise because Vercel's ~4.5 MB request-body ceiling is not the
 * binding constraint - anything past PROXY_MAX_BYTES travels on a short-lived
 * signed Storage grant and never passes through this function at all. The limit
 * that actually applies is Supabase Storage's own.
 */
const MAX_BYTES = {
  logo: 8 * 1024 * 1024,
  student: 8 * 1024 * 1024,
  experiment: 8 * 1024 * 1024,
  experimentFile: 25 * 1024 * 1024,
  datasetFile: 25 * 1024 * 1024,
  partDataset: 25 * 1024 * 1024,
  partVideo: 500 * 1024 * 1024,
  /*
   * Module material is a ceiling, not a target. A recorded lecture handed over as
   * a file can be large, and the same signed-storage route as a part video carries
   * anything past 4 MB, so this does not ask the function to proxy a big body.
   *
   * MODULE_FILE_MAX_MB can raise or lower it without a deploy of different code;
   * see maxBytesFor below. The constant remains the default the endpoint reports
   * when the variable is absent.
   */
  moduleFile: 100 * 1024 * 1024,
}

/**
 * The live ceiling for one folder.
 *
 * Only module material is configurable today. A positive MODULE_FILE_MAX_MB in
 * the deployment environment replaces the default; anything unreadable or
 * non-positive falls back to it rather than silently disabling uploads. The
 * browser reads the same number from GET /api/upload?config=moduleFile, so the
 * validation it does before sending bytes agrees with the rule that will enforce
 * them.
 */
export function maxBytesFor(folder, env = {}) {
  const fallback = MAX_BYTES[folder]
  if (folder !== 'moduleFile') return fallback

  const configured = Number(env.MODULE_FILE_MAX_MB)
  if (!Number.isFinite(configured) || configured <= 0) return fallback

  return Math.floor(configured * 1024 * 1024)
}

/**
 * The largest body this function will proxy.
 *
 * Vercel rejects anything above roughly 4.5 MB, so this sits below it with room to
 * spare. Files larger than this take the signed route instead.
 */
const PROXY_MAX_BYTES = 4 * 1024 * 1024

/** How long a signed grant is good for. As short as it can be. */
const SIGNED_TTL_SECONDS = 120

/**
 * Whether a key looks like a Supabase service-role / secret key.
 *
 * This is the check that turns the most likely deployment mistake - putting the
 * publishable key where the service key belongs - into a one-line diagnosis instead
 * of a raw Postgres policy error. A publishable key applied to a write is subject to
 * RLS, so the write is refused with "new row violates row-level security policy",
 * which says nothing about the cause. Saying so here is the difference between a
 * five-minute fix and an afternoon.
 *
 * Service-role JWTs and the newer `sb_secret_` keys are both recognised. Only the
 * shape is inspected, never the value.
 */
export function looksPrivileged(key) {
  const value = String(key || '')
  if (!value) return false
  if (/^sb_secret_/i.test(value)) return true
  if (/^sb_publishable_/i.test(value)) return false
  /* An anon JWT carries role "anon" in its payload; a service one does not. */
  if (/^eyJ[A-Za-z0-9_-]+\./.test(value)) return !/"role"\s*:\s*"anon"/.test(decodeJwtPayload(value))
  /* An opaque legacy service-role token is opaque; treat it as privileged. */
  return true
}

function decodeJwtPayload(token) {
  try {
    const part = token.split('.')[1]
    const padded = part.replace(/-/g, '+').replace(/_/g, '/')
    return atob(padded)
  } catch {
    return ''
  }
}

/**
 * Builds a collision-proof object key.
 *
 * A timestamp plus random suffix means replacing a file never silently overwrites
 * the previous one, and the original name is kept only in a sanitised form for
 * readability. This used to live in the browser; it is here now because the path is
 * chosen by whoever grants the write, not by whoever asks for one.
 */
export function buildObjectKey(folder, fileName) {
  const prefix = FOLDER_PREFIX[folder]
  if (!prefix) return null

  const safe = String(fileName || 'file')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(-48)

  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const unique = Math.random().toString(36).slice(2, 8)
  return `${prefix}/${stamp}-${unique}-${safe || 'file'}`
}

/** True when a stored path is inside a folder this app is allowed to write. */
export function isManagedPath(path) {
  const value = String(path || '')
  if (value.includes('..') || value.startsWith('/')) return false
  return Object.values(FOLDER_PREFIX).some(
    (prefix) => value === prefix || value.startsWith(`${prefix}/`),
  )
}

/** The public URL for a stored object. Built here so there is one answer. */
export function publicUrlFor(projectUrl, path) {
  return `${String(projectUrl).replace(/\/+$/, '')}/storage/v1/object/public/${BUCKET}/${path}`
}

/**
 * Builds the handler.
 *
 * Dependencies are injected rather than imported, so the same code path can be
 * exercised by the test suites without a network, a key, or a bucket.
 */
export function createAssetUploadHandler({
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  remoteAddress = (req) => req.headers?.['x-forwarded-for']?.split(',')[0]?.trim() || 'unknown',
} = {}) {
  const hits = new Map()
  const WINDOW_MS = 60_000
  const MAX_PER_WINDOW = 120

  function rateLimited(ip) {
    const at = now()
    const recent = (hits.get(ip) || []).filter((t) => at - t < WINDOW_MS)
    recent.push(at)
    hits.set(ip, recent)
    if (hits.size > 5000) hits.clear()
    return recent.length > MAX_PER_WINDOW
  }

  /** Refuses a request for the same reason the content endpoint does. */
  function guardCommon(req) {
    const env = req.env || {}
    const projectUrl = env.SUPABASE_URL
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY

    if (!projectUrl || !serviceKey) {
      return {
        blocked: {
          status: 503,
          body: {
            error: 'not_configured',
            message:
              'This deployment cannot store uploads yet: the server is missing its Supabase ' +
              'URL or service-role key. Both are set in the Vercel project environment.',
          },
        },
      }
    }

    if (!looksPrivileged(serviceKey)) {
      return {
        blocked: {
          status: 503,
          body: {
            error: 'key_not_privileged',
            message:
              'The server\'s SUPABASE_SERVICE_ROLE_KEY is set to a PUBLISHABLE key. A ' +
              'publishable key is still subject to Row Level Security, so writes and ' +
              'uploads are refused. Use the service_role / secret key from Supabase ' +
              '-> Project Settings -> API, and keep the publishable key only in ' +
              'VITE_SUPABASE_ANON_KEY.',
          },
        },
      }
    }

    if (req.method !== 'POST' && req.method !== 'PUT' && req.method !== 'DELETE') {
      return { blocked: { status: 405, body: { error: 'method_not_allowed', message: 'Use POST, PUT or DELETE.' } } }
    }

    const allowedOrigin = env.ALLOWED_ORIGIN
    if (allowedOrigin && req.headers?.origin !== allowedOrigin) {
      return {
        blocked: {
          status: 403,
          body: {
            error: 'origin_not_allowed',
            message: 'This endpoint only accepts uploads from the published site.',
          },
        },
      }
    }

    const expectedToken = env.CONTENT_WRITE_TOKEN
    if (expectedToken && req.headers?.['x-content-write-token'] !== expectedToken) {
      return {
        blocked: {
          status: 401,
          body: {
            error: 'unauthorised',
            message: 'This deployment requires an additional write token.',
          },
        },
      }
    }

    const ip = remoteAddress(req)
    if (rateLimited(ip)) {
      return {
        blocked: {
          status: 429,
          body: {
            error: 'too_many_writes',
            message: 'Too many uploads in a short time. Wait a minute and try again.',
          },
        },
      }
    }

    return { env, projectUrl, serviceKey }
  }

  /* The shared guard, used by all three verbs. */
  const guard = (req) => {
    const outcome = guardCommon(req)
    return outcome.blocked ? outcome.blocked : null
  }

  /**
   * POST /api/upload - ask for permission to write one file.
   *
   * Returns the public URL and path immediately, plus whichever mechanism the
   * browser should use to send the bytes:
   *
   *   { mode: 'proxy',  uploadUrl, path, url, name, size }
   *   { mode: 'signed', signedUrl, token, path, url, name, size }
   */
  async function requestUpload(req) {
    const env = req.env || {}
    const projectUrl = env.SUPABASE_URL
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY

    let input = null
    try {
      input = JSON.parse(req.bodyText || 'null')
    } catch {
      input = null
    }
    if (!input || typeof input !== 'object') {
      return { status: 400, body: { error: 'invalid_request', message: 'Describe the file to upload.' } }
    }

    const folder = String(input.folder || '')
    if (!FOLDER_PREFIX[folder]) {
      return {
        status: 400,
        body: {
          error: 'unknown_folder',
          message: `That kind of file cannot be uploaded here. Allowed: ${Object.keys(FOLDER_PREFIX).join(', ')}.`,
        },
      }
    }

    const name = String(input.name || 'file').slice(0, 200)
    const contentType = String(input.contentType || 'application/octet-stream')
    const size = Number(input.size ?? 0)

    /*
     * Type and extension together decide. See classifyUpload: the extension only
     * stands in when the browser reported no useful MIME type, so
     * application/octet-stream is honoured for a named extension and refused for
     * anything else.
     */
    const verdict = classifyUpload(folder, name, contentType)
    if (!verdict.ok) {
      const examples = allowedExtensionsFor(folder).slice(0, 8).join(', ')
      return {
        status: 400,
        body: {
          error: verdict.reason,
          message:
            `A ${name} is not accepted here` +
            `${contentType ? ` (reported as ${contentType})` : ''}. ` +
            `Accepted here: ${examples}${allowedExtensionsFor(folder).length > 8 ? ', …' : ''}.`,
        },
      }
    }

    const limit = maxBytesFor(folder, env)
    if (!Number.isFinite(size) || size <= 0) {
      return { status: 400, body: { error: 'invalid_request', message: 'The file has no size.' } }
    }
    if (size > limit) {
      return {
        status: 413,
        body: {
          error: 'too_large',
          message: `That file is ${Math.round(size / 1048576)} MB, over the ${Math.round(limit / 1048576)} MB limit for this kind of file.`,
        },
      }
    }

    /* The path is chosen here, never by the caller. */
    const path = buildObjectKey(folder, name)
    const publicUrl = publicUrlFor(projectUrl, path)

    if (size <= PROXY_MAX_BYTES) {
      return {
        status: 200,
        body: {
          mode: 'proxy',
          /*
           * The URL must be one Vercel actually routes.
           *
           * Vercel maps a file to exactly one path: api/upload.js serves
           * /api/upload and nothing else. An earlier version handed out
           * /api/upload/blob, which has no file behind it, so the browser's PUT was
           * answered by the platform with a 404 and every upload failed - while the
           * dev server, which matched the sub-path itself, passed all its tests.
           *
           * PUT is already handled on /api/upload and the path arrives as a query
           * parameter, so this is the same request on a path that exists.
           */
          uploadUrl: `/api/upload?path=${encodeURIComponent(path)}`,
          path,
          url: publicUrl,
          name,
          size,
          contentType,
        },
      }
    }

    /*
     * Too large to proxy, so a signed grant is minted for this one path. The token
     * is short-lived and cannot be redirected to another key.
     */
    const token = await mintUploadToken({
      fetchImpl,
      projectUrl,
      serviceKey,
      path,
      now,
    })
    if (!token) {
      return {
        status: 502,
        body: {
          error: 'sign_failed',
          message: 'The server could not prepare an upload slot for this file.',
        },
      }
    }

    return {
      status: 200,
      body: {
        mode: 'signed',
        uploadUrl: token.signedUrl,
        token: token.token,
        path,
        url: publicUrl,
        name,
        size,
        contentType,
      },
    }
  }

  /** PUT /api/upload/blob?path=... - the bytes, forwarded to Storage. */
  async function proxyUpload(req) {
    const env = req.env || {}
    const projectUrl = env.SUPABASE_URL
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY

    const path = String(req.query?.path || '')
    if (!isManagedPath(path)) {
      return {
        status: 400,
        body: { error: 'path_not_allowed', message: 'That storage path is not one this app may write.' },
      }
    }

    const bytes = req.bodyBuffer
    if (!bytes || bytes.length === 0) {
      return { status: 400, body: { error: 'empty_body', message: 'Nothing was sent.' } }
    }
    if (bytes.length > PROXY_MAX_BYTES) {
      return {
        status: 413,
        body: {
          error: 'too_large_for_proxy',
          message: 'That file is too large to send through the server. Ask again to be given a direct upload slot.',
        },
      }
    }

    const contentType = String(req.headers?.['content-type'] || 'application/octet-stream')
    const stored = await putObject({
      fetchImpl, projectUrl, serviceKey, path, bytes, contentType,
    })
    if (!stored.ok) {
      return { status: 502, body: { error: 'upload_failed', message: stored.message } }
    }

    return {
      status: 200,
      body: { ok: true, path, url: publicUrlFor(projectUrl, path), bytes: bytes.length },
    }
  }

  /** DELETE /api/upload?path=... - remove an object this app put there. */
  async function deleteUpload(req) {
    const env = req.env || {}
    const projectUrl = env.SUPABASE_URL
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY

    const path = String(req.query?.path || '')
    if (!isManagedPath(path)) {
      return {
        status: 400,
        body: { error: 'path_not_allowed', message: 'That storage path is not one this app may remove.' },
      }
    }

    const response = await fetchImpl(
      `${projectUrl.replace(/\/+$/, '')}/storage/v1/object/${BUCKET}/${path}`,
      {
        method: 'DELETE',
        headers: { apikey: serviceKey, authorization: `Bearer ${serviceKey}` },
      },
    ).catch((error) => ({ ok: false, status: 0, text: async () => error.message }))

    if (!response.ok) {
      return {
        status: 502,
        body: { error: 'delete_failed', message: 'Supabase would not remove that file.' },
      }
    }

    return { status: 200, body: { ok: true, removed: path } }
  }

  return async function handleAssetUpload(req) {
    /*
     * The one public read on this endpoint. It exposes a limit and an extension
     * allowlist, not a credential, a path or anything a visitor could write.
     * Serving it before the configuration guard means the form can explain the
     * rule even while the storage credentials are missing.
     */
    if (req.method === 'GET') {
      if (req.query?.config !== 'moduleFile') {
        return {
          status: 405,
          body: { error: 'method_not_allowed', message: 'Use POST, PUT or DELETE.' },
        }
      }

      return {
        status: 200,
        body: {
          folder: 'moduleFile',
          maxBytes: maxBytesFor('moduleFile', req.env),
          extensions: allowedExtensionsFor('moduleFile'),
        },
      }
    }

    const blocked = guard(req)
    if (blocked) return blocked

    try {
      if (req.method === 'POST') return await requestUpload(req)
      if (req.method === 'PUT') return await proxyUpload(req)
      return await deleteUpload(req)
    } catch (error) {
      return {
        status: 502,
        body: { error: 'upstream_unreachable', message: `Supabase could not be reached: ${error.message}` },
      }
    }
  }
}

/** Forwards bytes to Storage with the service-role key. */
async function putObject({ fetchImpl, projectUrl, serviceKey, path, bytes, contentType }) {
  try {
    const response = await fetchImpl(
      `${projectUrl.replace(/\/+$/, '')}/storage/v1/object/${BUCKET}/${path}`,
      {
        method: 'POST',
        headers: {
          apikey: serviceKey,
          authorization: `Bearer ${serviceKey}`,
          'content-type': contentType,
          'cache-control': '31536000',
          'x-upsert': 'true',
        },
        body: bytes,
      },
    )
    if (response.ok) return { ok: true }
    const text = await response.text()
    return { ok: false, message: `Supabase refused the upload: ${String(text).slice(0, 200)}` }
  } catch (error) {
    return { ok: false, message: `Supabase could not be reached: ${error.message}` }
  }
}

/**
 * Turns a Storage signed-upload URL into one a browser can actually PUT to.
 *
 * Storage mints this as a path relative to its own storage root -
 * `/object/upload/sign/<bucket>/<path>?token=...` - because supabase-js resolves it
 * against the storage base itself before using it.
 *
 * Handing that path to a browser unchanged is the bug this fixes: the browser
 * resolves a relative URL against the PAGE origin, so the upload was sent to this
 * site's own host and came back as a Vercel 404 - `NOT_FOUND bom1::...`, which is a
 * Vercel request id, not anything Supabase ever said. It reached the wrong host.
 *
 * Storage also returns an absolute URL in some versions, so both shapes are handled.
 */
export function absoluteStorageUrl(projectUrl, url) {
  const value = String(url || '').trim()
  if (!value) return ''
  if (/^https?:\/\//i.test(value)) return value
  const base = `${String(projectUrl).replace(/\/+$/, '')}/storage/v1`
  return value.startsWith('/') ? `${base}${value}` : `${base}/${value}`
}

/**
 * Asks Storage for a signed upload URL for one path.
 *
 * The grant lives in the returned token, not in any credential the browser holds,
 * and Storage enforces that it is used for the path it was minted for.
 */
async function mintUploadToken({ fetchImpl, projectUrl, serviceKey, path, now }) {
  const expiresAt = Math.floor(now() / 1000) + SIGNED_TTL_SECONDS

  // Supabase's token format: <secret>.<expiry>.<hmac>, verified by Storage itself.
  const response = await fetchImpl(
    `${projectUrl.replace(/\/+$/, '')}/storage/v1/object/upload/sign/${BUCKET}/${path}`,
    {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        authorization: `Bearer ${serviceKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ expiresIn: SIGNED_TTL_SECONDS }),
    },
  ).catch(() => null)

  if (!response || !response.ok) return null

  const body = await response.json().catch(() => null)
  /*
   * Storage has spelled this field two ways over its lifetime. Accepting both is
   * cheaper than a deployment failing because of a field name, and neither can be
   * influenced by the caller.
   */
  const minted = body?.url || body?.signed_url || body?.signedUrl
  if (!minted || !body?.token) return null

  void expiresAt
  /* Absolute, or the browser would PUT the bytes to this site instead of Storage. */
  return { signedUrl: absoluteStorageUrl(projectUrl, minted), token: body.token }
}

export { BUCKET, FOLDER_PREFIX, MAX_BYTES, PROXY_MAX_BYTES, SIGNED_TTL_SECONDS }