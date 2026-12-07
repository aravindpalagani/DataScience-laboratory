import { looksPrivileged } from './assetUpload.js'

/**
 * The canonical write path.
 *
 * Server-side only. Nothing under `src/` may import this, and nothing here may
 * import anything under `src/` that reads `import.meta.env` - this module runs in
 * the Vercel function and in the Vite dev server, neither of which is the browser.
 *
 * WHY A SERVER EXISTS AT ALL
 * --------------------------
 * A canonical write needs the service_role key, because Row Level Security is what
 * rejects an un-authorised write and the service role is the only credential that
 * is allowed through. The service_role key bypasses RLS by design, so putting it in
 * the browser would hand every visitor the ability to write. It is therefore read
 * from the environment here and nowhere else, and the browser never sees it.
 *
 * This inverts the previous arrangement. The browser used to write to PostgREST
 * directly with a session, and that made a persistent write depend on the visitor
 * holding a Supabase session - which, with no sign-in step in the interface, it
 * never could. The document now goes to this function, and the function decides.
 *
 * WHAT IS AND IS NOT PROTECTED
 * ----------------------------
 * The DATABASE is still protected exactly as before: RLS is untouched, and an
 * anonymous PostgREST write is still refused. That is a different claim from "this
 * endpoint is private", and the two must not be confused - see the report for the
 * residual risk and for the optional extra layer below.
 *
 * Optional hardening, all read from the environment and all off by default so the
 * endpoint works on a bare deployment:
 *
 *   ALLOWED_ORIGIN          exact origin that may POST. A browser cannot forge it.
 *   CONTENT_WRITE_TOKEN     shared secret required in x-content-write-token.
 *                          Intended for a deployment behind Vercel Firewall, or any
 *                          proxy that injects a header the public cannot set.
 */

/** The single row this app writes, and the table it lives in. */
const CONTENT_TABLE = 'site_content'
const CONTENT_ROW_ID = 'main'

/**
 * Whether a key looks like a Supabase service-role / secret key.
 *
 * Exported from assetUpload.js and re-used here so both endpoints diagnose a
 * misconfigured deployment the same way. See that module for why this matters: a
 * publishable key applied to a write is subject to Row Level Security, so the
 * failure arrives as "new row violates row-level security policy", which says
 * nothing about the cause.
 */

/** A document larger than this is a mistake or an attack, not an edit. */
const MAX_BODY_BYTES = 2 * 1024 * 1024

/** PostgREST reports an unknown column as PGRST204. */
function isMissingColumnError(status, body) {
  const text = typeof body === 'string' ? body : JSON.stringify(body ?? '')
  return status === 400 && /PGRST204|could not find the '?updated_by'?\s+column/i.test(text)
}

/**
 * Rejects a body that is not a content document.
 *
 * Cheap on purpose: this exists so a malformed or hostile request fails here,
 * with a clear message, instead of reaching the database and being stored.
 */
function validateDocument(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return 'The request body must be a content document.'
  }
  if (!Array.isArray(input.experiments) || !Array.isArray(input.students)) {
    return 'A content document must contain an "experiments" list and a "students" list.'
  }
  if (!input.site || typeof input.site !== 'object') {
    return 'A content document must contain a "site" block.'
  }
  if (typeof input.version !== 'number') {
    return 'A content document must carry a numeric "version".'
  }
  return null
}

/**
 * Builds the handler.
 *
 * Dependencies are injected rather than imported so the same code path can be
 * exercised by the test suites without a network, a key, or a database.
 *
 * @param {object} options
 * @param {typeof fetch} [options.fetchImpl] used for the Supabase calls
 * @param {() => number} [options.now] clock, for the rate-limit window
 * @param {(req: object) => string} [options.remoteAddress] client IP, for rate limiting
 */
export function createContentWriteHandler({
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  remoteAddress = (req) => req.headers?.['x-forwarded-for']?.split(',')[0]?.trim() || 'unknown',
} = {}) {
  /*
   * Rate limiting, per function instance.
   *
   * Best effort by nature: a serverless platform spreads instances across many
   * processes, so this bounds one instance's abuse rather than the deployment's.
   * It is here to make a runaway loop expensive, not to be a security boundary.
   */
  const hits = new Map()
  const WINDOW_MS = 60_000
  const MAX_PER_WINDOW = 30

  function rateLimited(ip) {
    const at = now()
    const recent = (hits.get(ip) || []).filter((t) => at - t < WINDOW_MS)
    recent.push(at)
    hits.set(ip, recent)
    if (hits.size > 5000) hits.clear()
    return recent.length > MAX_PER_WINDOW
  }

  return async function handleContentWrite(req) {
    const env = req.env || {}

    const url = env.SUPABASE_URL
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY

    /*
     * A misconfigured deployment must fail loudly and say nothing useful.
     *
     * Naming which variable is missing is safe - it is not a secret - and it is the
     * difference between a five-minute fix and an afternoon.
     */
    if (!url || !serviceKey) {
      return {
        status: 503,
        body: {
          error: 'not_configured',
          message:
            'This deployment cannot store content yet: the server is missing its Supabase ' +
            'URL or service-role key. Both are set in the Vercel project environment.',
        },
      }
    }

    /*
     * Refuse a publishable key before attempting anything.
     *
     * This is the single most likely deployment mistake, and left alone it produces
     * the least useful error there is: the write is subject to Row Level Security,
     * so Postgres answers "new row violates row-level security policy" - which reads
     * like a policy problem and is actually a credential problem. Catching it here
     * turns an afternoon into one line of configuration.
     */
    if (!looksPrivileged(serviceKey)) {
      return {
        status: 503,
        body: {
          error: 'key_not_privileged',
          message:
            'The server\'s SUPABASE_SERVICE_ROLE_KEY is set to a PUBLISHABLE key. A ' +
            'publishable key is still subject to Row Level Security, so every write is ' +
            'refused. Use the service_role / secret key from Supabase -> Project ' +
            'Settings -> API, and keep the publishable key only in VITE_SUPABASE_ANON_KEY.',
        },
      }
    }

    if (req.method === 'OPTIONS') {
      /* Same-origin only, so there is no CORS preflight to answer in practice. */
      return { status: 405, body: { error: 'method_not_allowed', message: 'Use POST.' } }
    }

    if (req.method !== 'POST') {
      return {
        status: 405,
        body: { error: 'method_not_allowed', message: 'Use POST.' },
      }
    }

    /*
     * Origin.
     *
     * A browser sets Origin on every cross-origin POST and JavaScript cannot forge
     * it, so this stops a page on another site from driving the endpoint with a
     * visitor's browser. It is not authentication: a script, curl or Postman sends
     * no Origin at all. When ALLOWED_ORIGIN is unset the check is skipped, because
     * a wrong guess would break the site rather than protect it.
     */
    const allowedOrigin = env.ALLOWED_ORIGIN
    if (allowedOrigin) {
      const origin = req.headers?.origin
      if (origin !== allowedOrigin) {
        return {
          status: 403,
          body: {
            error: 'origin_not_allowed',
            message: 'This endpoint only accepts writes from the published site.',
          },
        }
      }
    }

    /* Optional shared secret, for a deployment behind a firewall or proxy. */
    const expectedToken = env.CONTENT_WRITE_TOKEN
    if (expectedToken) {
      const presented = req.headers?.['x-content-write-token']
      if (presented !== expectedToken) {
        return {
          status: 401,
          body: {
            error: 'unauthorised',
            message: 'This deployment requires an additional write token.',
          },
        }
      }
    }

    /*
     * Operational guard, not an access gate. Developer Mode is open by design;
     * the rate limit bounds a runaway loop or a burst against this endpoint.
     */
    const ip = remoteAddress(req)
    if (rateLimited(ip)) {
      return {
        status: 429,
        body: {
          error: 'too_many_writes',
          message: 'Too many saves in a short time. Wait a minute and try again.',
        },
      }
    }

    const raw = req.bodyText ?? ''
    if (raw.length === 0) {
      return { status: 400, body: { error: 'empty_body', message: 'Nothing was sent.' } }
    }
    if (raw.length > MAX_BODY_BYTES) {
      return {
        status: 413,
        body: {
          error: 'too_large',
          message: 'That content is too large to store. Remove a photo or a long code listing.',
        },
      }
    }

    let document
    try {
      document = JSON.parse(raw)
    } catch {
      return {
        status: 400,
        body: { error: 'invalid_json', message: 'The content could not be read as JSON.' },
      }
    }

    const invalid = validateDocument(document)
    if (invalid) {
      return { status: 400, body: { error: 'invalid_document', message: invalid } }
    }

    const row = {
      id: CONTENT_ROW_ID,
      data: document,
      updated_at: new Date(now()).toISOString(),
      updated_by: req.actor ?? null,
    }

    /*
     * The write itself.
     *
     * PostgREST with the service_role key, which is the one credential RLS cannot
     * refuse - hence this living on the server. The apikey header is required by
     * PostgREST even though the bearer is what carries the role.
     */
    const endpoint = `${url.replace(/\/+$/, '')}/rest/v1/${CONTENT_TABLE}?on_conflict=id`

    const send = async (payload) => {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          apikey: serviceKey,
          authorization: `Bearer ${serviceKey}`,
          'content-type': 'application/json',
          /*
           * `resolution=merge-duplicates` is what makes this an UPSERT.
           *
           * A PostgREST POST is an INSERT, full stop. The `?on_conflict=id` on the
           * URL only names which unique constraint to use *once* a resolution strategy
           * is in effect - it does not turn an insert into one. Without this header
           * the statement was `INSERT INTO site_content ...` against a table that
           * already holds id="main", so every save came back:
           *
           *   23505 duplicate key value violates unique constraint "site_content_pkey"
           *
           * With it, PostgREST emits INSERT ... ON CONFLICT (id) DO UPDATE, which is
           * atomic, updates the one canonical row in place, and creates that row when
           * it is absent. No DELETE-then-INSERT, and no possibility of a second "main".
           *
           * `return=representation` is kept so the response carries the stored row.
           */
          prefer: 'resolution=merge-duplicates,return=representation',
        },
        body: JSON.stringify(payload),
      })
      const text = await response.text()
      return { status: response.status, text }
    }

    let attempt
    try {
      attempt = await send(row)
    } catch (error) {
      return {
        status: 502,
        body: {
          error: 'upstream_unreachable',
          message: `Supabase could not be reached: ${error.message}`,
        },
      }
    }

    /*
     * `updated_by` is optional in the schema this app expects, so a table created
     * without it gets one retry rather than a failure. The column name comes from
     * our own constant, never from the request, so this cannot be used to write to
     * a different column.
     */
    if (isMissingColumnError(attempt.status, attempt.text)) {
      const { updated_by, ...withoutColumn } = row
      try {
        attempt = await send(withoutColumn)
      } catch (error) {
        return {
          status: 502,
          body: {
            error: 'upstream_unreachable',
            message: `Supabase could not be reached: ${error.message}`,
          },
        }
      }
    }

    if (attempt.status >= 400) {
      /*
       * 42501 from a request this function made means the credential it sent is not
       * the privileged one - the same class of problem as above, reaching us from a
       * key whose shape was not obvious. Say that rather than passing Postgres'
       * wording through, which points at a policy that has not been changed.
       */
      const rls = /42501|row-level security/i.test(attempt.text)
      return {
        status: rls ? 503 : 502,
        body: rls
          ? {
              error: 'key_not_privileged',
              message:
                'Supabase refused the write under Row Level Security, which means the ' +
                'server is not using a privileged key. Check that ' +
                'SUPABASE_SERVICE_ROLE_KEY holds the service_role / secret key, not the ' +
                'publishable key.',
            }
          : {
              error: 'write_failed',
              // The upstream text is Supabase's own, about our own row. It carries no
              // credential: the key travels in a header and is never echoed.
              message: `Supabase refused to store the change: ${attempt.text.slice(0, 300)}`,
            },
      }
    }

    return {
      status: 200,
      body: {
        ok: true,
        id: CONTENT_ROW_ID,
        stored_at: row.updated_at,
        stored_by: row.updated_by,
      },
    }
  }
}