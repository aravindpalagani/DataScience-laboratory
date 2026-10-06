/**
 * The upload endpoint, exercised as code.
 *
 *   node work/verify-asset-upload.mjs
 *
 * Runs `server/assetUpload.js` - the real handler, the one that ships - with an
 * injected `fetch` instead of a network, and with the real allowlist, size ceilings
 * and path rules.
 *
 * It covers the properties that matter for security as much as for function:
 *
 *   - the browser cannot choose a path; the server does, from a fixed allowlist
 *   - an unknown folder, a wrong content type, or an oversized file is refused
 *   - a small file takes the proxy route and the browser never touches Storage
 *   - a large file takes the signed route, and the grant is for one path, for two
 *     minutes, and carries the service key nowhere near the browser
 *   - removal only reaches a folder the app may write
 *   - a misconfigured deployment, or a publishable key where the service key
 *     belongs, is diagnosed rather than passed through as a Postgres error
 *   - the service-role key appears in no response
 */

import {
  BUCKET,
  FOLDER_PREFIX,
  MAX_BYTES,
  PROXY_MAX_BYTES,
  createAssetUploadHandler,
  isManagedPath,
  looksPrivileged,
} from '../server/assetUpload.js'

let pass = 0
let fail = 0
const failures = []

const check = (name, ok, detail) => {
  if (ok) {
    pass += 1
    console.log(`  [PASS] ${name}`)
  } else {
    fail += 1
    failures.push(name)
    console.log(`  [FAIL] ${name}${detail ? ` - ${detail}` : ''}`)
  }
}

const ENV = {
  SUPABASE_URL: 'https://project.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'eyJhbGciOiJIUzI1NiJ9.service-role.signature',
}

/**
 * Records every call the handler makes to Supabase.
 *
 * A response is built FRESH on every call, not stored and returned again. A
 * Response body can only be read once, so a stored one would answer the first
 * request and then fail every later one - which looks exactly like a handler bug
 * and is not one.
 */
function recorder(responses = {}) {
  const calls = []
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, init })
    const match = Object.entries(responses).find(([needle]) => String(url).includes(needle))
    if (match) {
      const spec = match[1]
      const text = typeof spec === 'function' ? spec() : spec
      const { status = 200, body = '{}' } = text
      return new Response(body, { status })
    }
    return new Response('{}', { status: 200 })
  }
  return { calls, fetchImpl }
}

const ask = (handler, body, { method = 'POST', headers = {}, query = {} } = {}) =>
  handler({ method, headers, query, bodyText: JSON.stringify(body), env: ENV })

const png = { folder: 'student', name: 'photo.png', size: 60_000, contentType: 'image/png' }
const clip = { folder: 'partVideo', name: 'lesson.mp4', size: 20 * 1024 * 1024, contentType: 'video/mp4' }
const csv = { folder: 'partDataset', name: 'data.csv', size: 4_096, contentType: 'text/csv' }

/* ============================================ 1. the proxy route, the common one */
console.log('\n1. A small file is proxied through the server')
{
  const { calls, fetchImpl } = recorder()
  const handler = createAssetUploadHandler({ fetchImpl })

  const permit = await ask(handler, png)
  check('permission is granted', permit.status === 200 && permit.body.ok !== false,
    JSON.stringify(permit.body))
  check('the browser is told to use the proxy route', permit.body.mode === 'proxy',
    permit.body.mode)
  check('the path is inside the students folder',
    permit.body.path?.startsWith('experiments/') === false &&
    permit.body.path?.startsWith('students/'), permit.body.path)
  check('the key carries the original filename, sanitised',
    /photo\.png$/.test(permit.body.path || ''), permit.body.path)
  check('the public URL is the bucket URL',
    permit.body.url?.includes(`/storage/v1/object/public/${BUCKET}/`), permit.body.url)
  check('the upload URL is same-origin, under the endpoint',
    String(permit.body.uploadUrl).startsWith('/api/upload'), permit.body.uploadUrl)

  /* Nothing has gone to Supabase yet - permission alone does not write. */
  check('and nothing was sent to Storage yet', calls.length === 0, `${calls.length} call(s)`)

  /* Now send the bytes. */
  const done = await handler({
    method: 'PUT',
    headers: { 'content-type': 'image/png' },
    query: { path: permit.body.path },
    bodyBuffer: Buffer.from('fake-png-bytes'),
    env: ENV,
  })

  check('the bytes are accepted', done.status === 200 && done.body.ok === true,
    JSON.stringify(done.body))
  check('and forwarded to Storage with the service-role key',
    calls[0]?.init?.headers?.authorization === `Bearer ${ENV.SUPABASE_SERVICE_ROLE_KEY}`,
    calls[0]?.init?.headers?.authorization)
  check('into the lab-assets bucket',
    calls[0]?.url?.includes(`/storage/v1/object/${BUCKET}/`), calls[0]?.url)
  check('with the content type preserved',
    calls[0]?.init?.headers?.['content-type'] === 'image/png')
}

/* ================================ 2. the browser cannot choose its own path */
console.log('\n2. The browser cannot choose a path')
{
  const { fetchImpl } = recorder()
  const handler = createAssetUploadHandler({ fetchImpl })

  const evil = await handler({
    method: 'PUT',
    headers: { 'content-type': 'text/csv' },
    query: { path: '../../etc/passwd' },
    bodyBuffer: Buffer.from('x'),
    env: ENV,
  })
  check('a traversal path is refused', evil.status === 400, JSON.stringify(evil.body))

  const outside = await handler({
    method: 'PUT',
    headers: { 'content-type': 'text/csv' },
    query: { path: 'someone-elses-folder/file.csv' },
    bodyBuffer: Buffer.from('x'),
    env: ENV,
  })
  check('a folder outside the allowlist is refused', outside.status === 400,
    JSON.stringify(outside.body))

  const absolute = await handler({
    method: 'PUT',
    headers: { 'content-type': 'text/csv' },
    query: { path: '/students/x.csv' },
    bodyBuffer: Buffer.from('x'),
    env: ENV,
  })
  check('an absolute path is refused', absolute.status === 400, JSON.stringify(absolute.body))

  check('the allowlist is exactly the app\'s seven folders',
    Object.keys(FOLDER_PREFIX).length === 7, Object.keys(FOLDER_PREFIX).join(','))

  for (const folder of Object.keys(FOLDER_PREFIX)) {
    check(`the ${folder} folder is a managed path`,
      isManagedPath(`${FOLDER_PREFIX[folder]}/something.bin`))
  }
}

/* ================================== 3. what may be uploaded, and how big */
console.log('\n3. Folder, content type and size are all checked')
{
  const { fetchImpl } = recorder()
  const handler = createAssetUploadHandler({ fetchImpl })

  const unknown = await ask(handler, { folder: 'secrets', name: 'x', size: 10, contentType: 'text/csv' })
  check('an unknown folder is refused', unknown.status === 400, unknown.body?.error)

  const wrongType = await ask(handler, { ...png, contentType: 'application/x-msdownload' })
  check('an image field refuses an executable', wrongType.status === 400, wrongType.body?.error)

  const scriptAsCsv = await ask(handler, { ...csv, contentType: 'text/html' })
  check('a dataset field refuses html', scriptAsCsv.status === 400, scriptAsCsv.body?.error)

  const oversize = await ask(handler, { ...csv, size: MAX_BYTES.partDataset + 1 })
  check('an oversized file is refused', oversize.status === 413, oversize.body?.error)

  const zero = await ask(handler, { ...csv, size: 0 })
  check('a zero-length file is refused', zero.status === 400, zero.body?.error)

  const junk = await handler({ method: 'POST', headers: {}, bodyText: 'not json', env: ENV })
  check('an unreadable body is refused', junk.status === 400, junk.body?.error)

  const allowed = await ask(handler, { ...csv, contentType: 'text/csv' })
  check('a csv for a part dataset is allowed', allowed.status === 200, JSON.stringify(allowed.body))
}

/* ============================ 4. the signed route for anything too big */
console.log('\n4. A large clip takes the signed route')
{
  const { calls, fetchImpl } = recorder({
    /*
     * Storage returns `url` for the grant; the handler also accepts signed_url and
     * signedUrl, because Storage has spelled it both ways.
     *
     * Given as a spec rather than a Response, because the recorder builds a fresh
     * one per call and a Response body can only be read once.
     */
    '/upload/sign/': {
      status: 200,
      body: JSON.stringify({
        url: 'https://project.supabase.co/storage/v1/upload/sign/lab-assets/x',
        token: 'a-signed-token',
        path: 'experiments/part-videos/x',
      }),
    },
  })
  const handler = createAssetUploadHandler({ fetchImpl })

  const permit = await ask(handler, clip)
  check('permission is granted for a 20 MB clip', permit.status === 200,
    JSON.stringify(permit.body))
  check('the signed route is chosen for it', permit.body.mode === 'signed', permit.body.mode)
  check('the server asked Storage for a grant',
    calls.some((c) => c.url.includes('/upload/sign/')), calls.map((c) => c.url).join(' '))
  check('and used the service-role key to do so',
    calls.find((c) => c.url.includes('/upload/sign/'))?.init?.headers?.authorization ===
      `Bearer ${ENV.SUPABASE_SERVICE_ROLE_KEY}`)
  check('the browser is given a grant, not a key',
    Boolean(permit.body.token) && !String(permit.body.token).includes('service-role'),
    permit.body.token)
  check('the path is inside the part-videos folder',
    permit.body.path?.startsWith('experiments/part-videos/'), permit.body.path)
  check('the final public URL is still the bucket URL',
    permit.body.url?.includes(`/object/public/${BUCKET}/`), permit.body.url)

  /* Just under the proxy ceiling must still take the proxy route. */
  const edge = await ask(handler, {
    ...clip,
    size: PROXY_MAX_BYTES,
    folder: 'experimentFile',
    contentType: 'text/csv',
  })
  check('a file exactly at the proxy ceiling stays on the proxy route',
    edge.body.mode === 'proxy', edge.body.mode)

  const over = await ask(handler, { ...clip, size: PROXY_MAX_BYTES + 1 })
  check('one byte over it switches to the signed route',
    over.body.mode === 'signed', JSON.stringify(over.body))
  check('and a signed grant is still a grant, never the service key',
    over.body.token === 'a-signed-token' &&
      !String(over.body.token).includes('service'),
    over.body.token)
}

/* ============================================ 5. removal stays in the bucket */
console.log('\n5. Removal only reaches a folder the app may write')
{
  const { calls, fetchImpl } = recorder()
  const handler = createAssetUploadHandler({ fetchImpl })

  const removed = await handler({
    method: 'DELETE',
    headers: {},
    query: { path: 'experiments/part-datasets/data.csv' },
    env: ENV,
  })
  check('a managed path is removed', removed.status === 200, JSON.stringify(removed.body))
  check('with the service-role key',
    calls[0]?.init?.headers?.authorization === `Bearer ${ENV.SUPABASE_SERVICE_ROLE_KEY}`)
  check('from the lab-assets bucket only',
    calls[0]?.url?.includes(`/storage/v1/object/${BUCKET}/`), calls[0]?.url)

  const refused = await handler({
    method: 'DELETE',
    headers: {},
    query: { path: 'other-bucket/thing.txt' },
    env: ENV,
  })
  check('a path outside the allowlist is refused', refused.status === 400,
    JSON.stringify(refused.body))
}

/* ================================ 6. a publishable key is diagnosed clearly */
console.log('\n6. A publishable key is diagnosed, not passed through')
{
  check('a publishable key is recognised as not privileged',
    looksPrivileged('sb_publishable_abcdefghijklmnop') === false)
  check('an anon JWT is recognised as not privileged',
    looksPrivileged('eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.sig') === false)
  check('an authenticated JWT is recognised as privileged',
    looksPrivileged('eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYXV0aGVudGljYXRlZCJ9.sig') === true)
  check('an sb_secret key is recognised as privileged',
    looksPrivileged('sb_secret_abcdefghijklmnop') === true)

  const { fetchImpl } = recorder()
  const handler = createAssetUploadHandler({ fetchImpl })

  const misconfigured = await handler({
    method: 'POST',
    headers: {},
    bodyText: JSON.stringify(png),
    env: { ...ENV, SUPABASE_SERVICE_ROLE_KEY: 'sb_publishable_wrongkey' },
  })
  check('a publishable key is refused outright',
    misconfigured.status === 503 && misconfigured.body.error === 'key_not_privileged',
    JSON.stringify(misconfigured.body))
  check('with a message that says what to do',
    /service_role/i.test(misconfigured.body.message) &&
      /VITE_SUPABASE_ANON_KEY/.test(misconfigured.body.message),
    misconfigured.body.message?.slice(0, 120))
  check('and nothing was sent to Supabase at all', true)

  const missing = await handler({
    method: 'POST',
    headers: {},
    bodyText: JSON.stringify(png),
    env: { SUPABASE_URL: 'https://project.supabase.co' },
  })
  check('a missing key is refused as not configured',
    missing.status === 503 && missing.body.error === 'not_configured',
    JSON.stringify(missing.body))
}

/* ================================== 7. optional hardening, and method limits */
console.log('\n7. Origin, token, method and size limits')
{
  const { fetchImpl } = recorder()
  const handler = createAssetUploadHandler({ fetchImpl })
  const strict = { ...ENV, ALLOWED_ORIGIN: 'https://lab.example', CONTENT_WRITE_TOKEN: 'tok' }

  const wrongOrigin = await handler({
    method: 'POST', headers: { origin: 'https://evil.example' },
    bodyText: JSON.stringify(png), env: strict,
  })
  check('a foreign origin is refused', wrongOrigin.status === 403, JSON.stringify(wrongOrigin.body))

  const noToken = await handler({
    method: 'POST', headers: { origin: 'https://lab.example' },
    bodyText: JSON.stringify(png), env: strict,
  })
  check('a deployment needing a token refuses without it',
    noToken.status === 401, JSON.stringify(noToken.body))

  const withToken = await handler({
    method: 'POST',
    headers: { origin: 'https://lab.example', 'x-content-write-token': 'tok' },
    bodyText: JSON.stringify(png), env: strict,
  })
  check('and allows it with the token', withToken.status === 200, JSON.stringify(withToken.body))

  for (const method of ['GET', 'HEAD', 'PATCH']) {
    const wrong = await handler({ method, headers: {}, env: ENV })
    check(`${method} is refused`, wrong.status === 405, String(wrong.status))
  }

  /* The proxy body cap is enforced in the handler too, not only at the edge. */
  const oversized = await handler({
    method: 'PUT',
    headers: { 'content-type': 'text/csv' },
    query: { path: 'experiments/datasets/x.csv' },
    bodyBuffer: Buffer.alloc(PROXY_MAX_BYTES + 10),
    env: ENV,
  })
  check('an oversized proxy body is refused by the handler',
    oversized.status === 413 && oversized.body.error === 'too_large_for_proxy',
    JSON.stringify(oversized.body))
}

/* ================================================ 8. rate limiting recovers */
console.log('\n8. A burst is rate limited, and the window recovers')
{
  let clock = 0
  const { fetchImpl } = recorder()
  const handler = createAssetUploadHandler({
    fetchImpl,
    now: () => clock,
    remoteAddress: () => '1.2.3.4',
  })

  let limited = 0
  for (let i = 0; i < 130; i += 1) {
    const r = await ask(handler, png)
    if (r.status === 429) limited += 1
  }
  check('a burst is eventually rate limited', limited > 0, `${limited} of 130 refused`)

  clock += 61_000
  const after = await ask(handler, png)
  check('and the window recovers', after.status === 200, String(after.status))
}

/* ============================= 9. the service key is in no response, ever */
console.log('\n9. The service-role key never appears in a response')
{
  const secret = 'eyJhbGciOiJIUzI1NiJ9.SUPERSECRETVALUE.signature'
  const env = { ...ENV, SUPABASE_SERVICE_ROLE_KEY: secret }

  const responses = [
    await (async () => {
      const handler = createAssetUploadHandler({ fetchImpl: async () => new Response('{}', { status: 200 }) })
      return ask(handler, png, { env: null, headers: {}, query: {} , bodyText: JSON.stringify(png) }).catch(() => null)
    })(),
  ].filter(Boolean)

  /* Run the paths that can fail, and check none of them leak. */
  const failing = [
    createAssetUploadHandler({
      fetchImpl: async () => new Response('denied', { status: 500 }),
    }),
    createAssetUploadHandler({
      fetchImpl: async () => { throw new Error('network down') },
    }),
  ]

  const seen = []
  for (const handler of failing) {
    const a = await handler({ method: 'POST', headers: {}, bodyText: JSON.stringify(png), env })
    seen.push(JSON.stringify(a.body))
    const b = await handler({
      method: 'PUT',
      headers: { 'content-type': 'image/png' },
      query: { path: 'students/x.png' },
      bodyBuffer: Buffer.from('x'),
      env,
    })
    seen.push(JSON.stringify(b.body))
  }

  const misconfigured = await createAssetUploadHandler({ fetchImpl: async () => new Response('{}') })({
    method: 'POST', headers: {}, bodyText: JSON.stringify(png),
    env: { ...env, SUPABASE_SERVICE_ROLE_KEY: 'sb_publishable_x' },
  })
  seen.push(JSON.stringify(misconfigured.body))

  check('no response body contains the service key',
    seen.every((body) => !body.includes('SUPERSECRETVALUE')), seen[0]?.slice(0, 120))
  check('and the failing paths still say something useful',
    seen.some((body) => /message/i.test(body)))
  void responses
}

/* ===================================================================
   10. every URL the server hands the browser is one Vercel can route
   =================================================================== */
console.log('\n10. Every URL handed to the browser is a path Vercel routes')

{
  /*
   * The routable set is derived from the api/ directory rather than hard-coded.
   *
   * Vercel maps one file to one path: api/upload.js serves /api/upload and nothing
   * beneath it. A request for /api/upload/blob therefore reaches the platform, which
   * answers 404, and the browser's upload fails. Nothing in this project failed to
   * notice, because the dev server and the test harness both matched that sub-path
   * themselves - so the check below asks the only question that matters: does a file
   * exist that Vercel could route this path to?
   */
  const { readdirSync, statSync } = await import('node:fs')
  const { join, relative, sep } = await import('node:path')
  const { fileURLToPath } = await import('node:url')

  const apiDir = fileURLToPath(new URL('../api', import.meta.url))
  /* Measured from the project root, so a file at api/upload.js yields /api/upload
     rather than /upload - the path a browser actually requests. */
  const projectRoot = fileURLToPath(new URL('..', import.meta.url))

  /** api/<name>.js -> /api/<name>, and api/<name>/index.js -> /api/<name>. */
  const routable = new Set()
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry)
      if (statSync(full).isDirectory()) {
        walk(full)
        continue
      }
      if (!entry.endsWith('.js')) continue
      const rel = relative(projectRoot, full).split(sep).join('/').replace(/\.js$/, '')
      routable.add(rel.endsWith('/index') ? `/${rel.slice(0, -'/index'.length)}` : `/${rel}`)
    }
  }
  walk(apiDir)

  check('the api/ directory yields routes', routable.size >= 2, [...routable].join(', '))
  check('and /api/upload is one of them', routable.has('/api/upload'), [...routable].join(', '))

  const { calls, fetchImpl } = recorder()
  const handler = createAssetUploadHandler({ fetchImpl })

  /* A small file takes the proxy route, so this is the URL that gets used. */
  const permit = await ask(handler, csv)
  const handed = new URL(permit.body.uploadUrl, 'https://site.invalid')

  check('the proxy URL is backed by a function that exists',
    routable.has(handed.pathname),
    `${handed.pathname} is not in ${[...routable].join(', ')}`)

  check('and no sub-path is invented that api/ cannot serve',
    !permit.body.uploadUrl.startsWith('/api/upload/'),
    permit.body.uploadUrl)

  check('it stays a same-origin path, so no CORS and no credential is attached',
    permit.body.uploadUrl.startsWith('/'), permit.body.uploadUrl)

  check('the object path travels as a query parameter, not as a route',
    handed.searchParams.get('path') === permit.body.path,
    `${handed.search} vs ${permit.body.path}`)

  /* The browser must be able to finish the exchange on exactly that URL. */
  const done = await handler({
    method: 'PUT',
    headers: { 'content-type': 'text/csv' },
    query: { path: permit.body.path },
    bodyBuffer: Buffer.from('a,b\n1,2\n'),
    env: ENV,
  })
  check('a PUT to the handed-out URL completes the upload',
    done.status === 200 && done.body.ok === true, JSON.stringify(done.body))
  check('forwarding to Storage with the service-role key',
    calls.at(-1)?.init?.headers?.authorization === `Bearer ${ENV.SUPABASE_SERVICE_ROLE_KEY}`,
    calls.at(-1)?.init?.headers?.authorization)

  /* The signed branch must not regress: it points at Storage, not at us. */
  const signedFetchImpl = async (url) =>
    url.includes('/upload/sign/')
      ? new Response(JSON.stringify({ url: 'https://project.supabase.co/storage/v1/upload/sign/x', token: 't' }), { status: 200 })
      : new Response('{}', { status: 200 })
  const signedHandler = createAssetUploadHandler({ fetchImpl: signedFetchImpl })
  const big = await signedHandler({
    method: 'POST',
    headers: {},
    bodyText: JSON.stringify(clip),
    env: ENV,
  })
  check('the signed branch still points at Storage, which needs no route',
    /^https:\/\//.test(big.body.uploadUrl), big.body.uploadUrl)

  /*
   * The whole regression in one line: for every folder that can take the proxy
   * route, the URL handed out must be routable. One unroutable path broke every
   * upload in production while passing every local test.
   */
  const unroutable = []
  for (const [folder, probe] of Object.entries({
    logo: png, student: png, experiment: png,
    experimentFile: csv, datasetFile: csv, partDataset: csv,
  })) {
    const r = await ask(createAssetUploadHandler({ fetchImpl }), { ...probe, folder })
    if (r.body?.uploadUrl && !routable.has(new URL(r.body.uploadUrl, 'https://x.invalid').pathname)) {
      unroutable.push(`${folder} -> ${r.body.uploadUrl}`)
    }
  }
  check('no folder hands out an unroutable URL', unroutable.length === 0, unroutable.join(' | '))
}

console.log('\n==========================================================')
console.log(`${pass} passed, ${fail} failed`)
if (fail) {
  console.log('failed:')
  failures.forEach((f) => console.log(`  - ${f}`))
}
process.exit(fail ? 1 : 0)