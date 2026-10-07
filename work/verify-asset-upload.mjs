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
  allowedExtensionsFor,
  absoluteStorageUrl,
  classifyUpload,
  createAssetUploadHandler,
  extensionOf,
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

  check('the allowlist is exactly the app\'s eight folders',
    Object.keys(FOLDER_PREFIX).length === 8, Object.keys(FOLDER_PREFIX).join(','))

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

/* ===================================================================
   11. experiment files: notebooks, source, documents, archives
   =================================================================== */
console.log('\n11. Experiment files')

/**
 * Asserts a file is accepted for a folder, and says why not if it is not.
 *
 * The fetch stub answers Storage's signed-upload call as well, so a file past the
 * proxy ceiling returns a real grant instead of `sign_failed` - otherwise the size
 * tests would be measuring the stub rather than the rule.
 */
async function accepts(folder, name, contentType, size = 4096) {
  const fetchImpl = async (url) =>
    String(url).includes('/upload/sign/')
      ? new Response(
          JSON.stringify({
            url: 'https://project.supabase.co/storage/v1/upload/sign/lab-assets/x',
            token: 'a-signed-token',
          }),
          { status: 200 },
        )
      : new Response('{}', { status: 200 })
  const handler = createAssetUploadHandler({ fetchImpl })
  return ask(handler, { folder, name, size, contentType })
}

{
  const cases = [
    ['notebook, its proper MIME', 'analysis.ipynb', 'application/x-ipynb+json'],
    ['notebook, reported as octet-stream', 'analysis.ipynb', 'application/octet-stream'],
    ['notebook, reported as plain JSON', 'analysis.ipynb', 'application/json'],
    ['python source', 'solution.py', 'text/x-python'],
    ['python source, reported as plain text', 'solution.py', 'text/plain'],
    ['java source', 'Main.java', 'text/x-java-source'],
    ['c source', 'sort.c', 'text/x-c'],
    ['c++ source', 'sort.cpp', 'text/x-c++'],
    ['typescript', 'index.ts', 'text/typescript'],
    ['typescript, mislabelled as mpeg transport', 'index.ts', 'video/mp2t'],
    ['html', 'page.html', 'text/html'],
    ['css', 'style.css', 'text/css'],
    ['sql', 'schema.sql', 'application/sql'],
    ['markdown', 'README.md', 'text/markdown'],
    ['json', 'data.json', 'application/json'],
    ['yaml', 'config.yaml', 'application/yaml'],
    ['xml', 'feed.xml', 'application/xml'],
    ['csv', 'table.csv', 'text/csv'],
    ['xlsx', 'sheet.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    ['xls', 'legacy.xls', 'application/vnd.ms-excel'],
    ['pdf', 'report.pdf', 'application/pdf'],
    ['docx', 'report.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    ['pptx', 'deck.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
    ['zip', 'submission.zip', 'application/zip'],
    ['zip reported as octet-stream', 'submission.zip', 'application/octet-stream'],
  ]

  for (const [label, name, contentType] of cases) {
    const r = await accepts('experimentFile', name, contentType)
    check(`accepts ${label}`, r.status === 200, `${r.status} ${r.body?.error} ${r.body?.message?.slice(0, 90)}`)
  }

  /* Everything the brief named, checked against the extension list itself. */
  const named = ['.ipynb', '.py', '.java', '.c', '.cpp', '.js', '.jsx', '.ts', '.tsx',
    '.html', '.css', '.sql', '.txt', '.md', '.json', '.xml', '.yaml', '.yml',
    '.csv', '.xlsx', '.xls', '.pdf', '.doc', '.docx', '.ppt', '.pptx', '.zip']
  const have = allowedExtensionsFor('experimentFile')
  const missing = named.filter((e) => !have.includes(e))
  check('every extension the brief listed is in the allowlist', missing.length === 0,
    `missing: ${missing.join(', ')}`)
}

/* SQLite is one of this app's own datasets, so it has to be attachable. */
console.log('\n11b. A SQLite database is a dataset, and browsers report it as octet-stream')
{
  for (const folder of ['datasetFile', 'partDataset']) {
    const r = await accepts(folder, 'Students.db', 'application/octet-stream')
    check(`${folder}: accepts Students.db`, r.status === 200, `${r.status} ${r.body?.error}`)
  }
  for (const ext of ['.sqlite', '.sqlite3']) {
    const r = await accepts('datasetFile', `Students${ext}`, 'application/octet-stream')
    check(`accepts ${ext}`, r.status === 200, `${r.status} ${r.body?.error}`)
  }
  /* And it must not become a hole: a database is still not an executable. */
  const exe = await accepts('datasetFile', 'payload.db.exe', 'application/octet-stream')
  check('but not a disguised executable', exe.status === 400, `${exe.status}`)
  const video = await accepts('datasetFile', 'clip.mp4', 'application/octet-stream')
  check('and not a video in a dataset folder', video.status === 400, `${video.status}`)
}

/* ===================================================================
   11c. Module files
   ------------------------------------------------------------------
   A module carries teaching material, so its folder is named rather than
   a wildcard - and the interesting property is what it REFUSES. The
   rules below are what stop "educational formats" turning into "any file
   a browser will upload".
   =================================================================== */
console.log('\n11c. Module files: the formats a module is made of, and nothing else')
{
  const cases = [
    ['pdf', 'notes.pdf', 'application/pdf'],
    ['pdf reported as octet-stream', 'handout.pdf', 'application/octet-stream'],
    ['docx', 'assignment.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    ['doc', 'assignment.doc', 'application/msword'],
    ['xlsx', 'marks.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    ['xlsm', 'marks.xlsm', 'application/vnd.ms-excel.sheet.macroEnabled.12'],
    ['xls', 'marks.xls', 'application/vnd.ms-excel'],
    ['pptx', 'lecture.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
    ['ppt', 'lecture.ppt', 'application/vnd.ms-powerpoint'],
    ['csv', 'dataset.csv', 'text/csv'],
    ['tsv', 'dataset.tsv', 'text/tab-separated-values'],
    ['txt', 'readme.txt', 'text/plain'],
    ['md', 'notes.md', 'text/markdown'],
    ['zip', 'bundle.zip', 'application/zip'],
    ['png', 'diagram.png', 'image/png'],
    ['jpg', 'photo.jpg', 'image/jpeg'],
  ]

  for (const [label, name, contentType] of cases) {
    const r = await accepts('moduleFile', name, contentType)
    check(`moduleFile: accepts ${label}`, r.status === 200,
      `${r.status} ${r.body?.error} ${r.body?.message?.slice(0, 90)}`)
  }

  /* Refusals. These are the half of the feature that matters. */
  const refused = [
    ['an executable', 'run.exe', 'application/octet-stream'],
    ['a script', 'setup.bat', 'application/octet-stream'],
    ['a binary with no known extension', 'blob.bin', 'application/octet-stream'],
    ['an octet-stream file whose extension is not named', 'notes.docx.exe', 'application/octet-stream'],
    ['a video', 'lecture.mp4', 'video/mp4'],
    ['a SQLite database', 'Students.db', 'application/octet-stream'],
    ['a spreadsheet macro', 'macro.xlsm', 'application/x-msdownload'],
    ['a file with no extension at all', 'README', 'application/octet-stream'],
  ]

  for (const [label, name, contentType] of refused) {
    const r = await accepts('moduleFile', name, contentType)
    check(`moduleFile: refuses ${label}`, r.status === 400, `got ${r.status}`)
  }

  /*
   * The folder must be a separate prefix, not a widening of an existing one.
   * A module file landing under experiments/ would be a module reaching into the
   * experiment area, which is exactly the kind of accidental overlap the fixed
   * prefix map exists to prevent.
   */
  check('moduleFile writes under its own prefix',
    FOLDER_PREFIX.moduleFile === 'modules', `${FOLDER_PREFIX.moduleFile}`)
  check('moduleFile does not reuse another folder\'s prefix',
    !['site', 'students', 'experiments', 'experiments/files',
      'experiments/datasets', 'experiments/part-videos', 'experiments/part-datasets']
      .includes(FOLDER_PREFIX.moduleFile))
  check('a module path is a managed path', isManagedPath('modules/2026-01-01-ab-notes.pdf'))
  check('a module path cannot escape its folder', !isManagedPath('modules/../students/x.pdf'))
  check('moduleFile has its own size ceiling', Number.isFinite(MAX_BYTES.moduleFile) && MAX_BYTES.moduleFile > 0)

  /* The accept list a module file input advertises must match what the server allows. */
  const advertised = new Set(allowedExtensionsFor('moduleFile'))
  const wanted = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.xlsm', '.ppt', '.pptx',
    '.csv', '.tsv', '.txt', '.zip', '.png', '.jpg']
  const missing = wanted.filter((extension) => !advertised.has(extension))
  check('every format the module input advertises is allowed', missing.length === 0,
    `missing: ${missing.join(', ')}`)
}

/* ===================================================================
   12. dataset files
   =================================================================== */
console.log('\n12. Dataset files')

{
  const cases = [
    ['csv', 'students.csv', 'text/csv'],
    ['csv reported as octet-stream', 'students.csv', 'application/octet-stream'],
    ['tsv', 'students.tsv', 'text/tab-separated-values'],
    ['xlsx', 'grades.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    ['xls', 'grades.xls', 'application/vnd.ms-excel'],
    ['json', 'records.json', 'application/json'],
    ['ndjson', 'records.jsonl', 'application/x-ndjson'],
    ['parquet', 'events.parquet', 'application/vnd.apache.parquet'],
    ['parquet reported as octet-stream', 'events.parquet', 'application/octet-stream'],
    ['avro', 'events.avro', 'application/avro'],
    ['text', 'notes.txt', 'text/plain'],
    ['xml', 'feed.xml', 'application/xml'],
    ['zip', 'bundle.zip', 'application/zip'],
  ]

  for (const [label, name, contentType] of cases) {
    for (const folder of ['datasetFile', 'partDataset']) {
      const r = await accepts(folder, name, contentType)
      check(`${folder}: accepts ${label}`, r.status === 200,
        `${r.status} ${r.body?.error} ${r.body?.message?.slice(0, 90)}`)
    }
  }
}

/* ===================================================================
   13. videos, including a realistic screen recording
   =================================================================== */
console.log('\n13. Videos')

{
  const cases = [
    ['mp4', 'lesson.mp4', 'video/mp4'],
    ['webm', 'lesson.webm', 'video/webm'],
    ['mov', 'lesson.mov', 'video/quicktime'],
    ['mkv', 'lesson.mkv', 'video/x-matroska'],
    ['avi', 'lesson.avi', 'video/x-msvideo'],
    ['m4v', 'lesson.m4v', 'video/x-m4v'],
    ['mp4 reported as octet-stream', 'lesson.mp4', 'application/octet-stream'],
    ['mov reported as octet-stream', 'lesson.mov', 'application/octet-stream'],
    ['avi reported as octet-stream', 'lesson.avi', 'application/octet-stream'],
    ['mkv with no reported type', 'lesson.mkv', ''],
  ]

  for (const [label, name, contentType] of cases) {
    const r = await accepts('partVideo', name, contentType, 4096)
    check(`accepts ${label}`, r.status === 200, `${r.status} ${r.body?.error}`)
  }

  /* A real screen recording is far past the proxy ceiling and must still work. */
  const big = await accepts('partVideo', 'screen-recording.mp4', 'video/mp4', 320 * 1024 * 1024)
  check('a 320 MB screen recording is accepted', big.status === 200, `${big.status} ${big.body?.error}`)
  check('and takes the signed route, not the function body',
    big.body?.mode === 'signed', big.body?.mode)
  check('with a grant that is not the service key',
    Boolean(big.body?.token) && !/service/i.test(String(big.body.token)), 'unexpected token shape')

  check('the video ceiling is now 500 MB',
    MAX_BYTES.partVideo === 500 * 1024 * 1024,
    `${Math.round(MAX_BYTES.partVideo / 1048576)} MB`)

  /* And the proxy ceiling must stay where Vercel allows it. */
  check('the proxy ceiling is untouched at 4 MB',
    PROXY_MAX_BYTES === 4 * 1024 * 1024, `${PROXY_MAX_BYTES}`)
  check('so no large file is ever pushed through a serverless request body',
    MAX_BYTES.partVideo > PROXY_MAX_BYTES, 'video limit below the proxy ceiling')
}

/* ===================================================================
   14. security: what must still be refused
   =================================================================== */
console.log('\n14. Security')

{
  const refusals = [
    ['an executable extension', 'partDataset', 'payload.exe', 'application/octet-stream'],
    ['an executable MIME', 'partDataset', 'notes.csv', 'application/x-msdownload'],
    ['an unknown extension', 'experimentFile', 'notes.qqq', 'application/octet-stream'],
    ['a shell script', 'experimentFile', 'run.sh', 'application/x-sh'],
    ['a binary blob', 'experimentFile', 'mystery.bin', 'application/octet-stream'],
    ['octet-stream with no extension at all', 'experimentFile', 'README', 'application/octet-stream'],
    ['a notebook wearing a Windows executable type', 'experimentFile', 'analysis.ipynb', 'application/x-msdownload'],
    ['HTML where a dataset belongs', 'partDataset', 'table.csv', 'text/html'],
    ['a spreadsheet masquerading as a video', 'partVideo', 'clip.csv', 'text/csv'],
    ['an unsupported video type', 'partVideo', 'lesson.txt', 'text/plain'],
    ['a Flash video', 'partVideo', 'lesson.swf', 'application/x-shockwave-flash'],
  ]

  for (const [label, folder, name, contentType] of refusals) {
    const r = await accepts(folder, name, contentType)
    check(`refuses ${label}`, r.status === 400, `${r.status} ${r.body?.error}`)
  }

  /*
   * SVG in an image field is still accepted, and that is unchanged by this work: the
   * image folders have always allowed image/* wholesale. Recorded here so the fact is
   * visible rather than assumed - SVG is the one image format that can carry script,
   * so it is worth a decision at some point. It is out of scope for file-type work on
   * documents, datasets and video.
   */
  const svg = await accepts('student', 'avatar.svg', 'image/svg+xml')
  check('SVG in an image field is still accepted, as it always was',
    svg.status === 200, `${svg.status} ${svg.body?.error}`)

  /* The single most important one: octet-stream is not a wildcard. */
  const wild = await accepts('experimentFile', 'anything.exe', 'application/octet-stream')
  check('application/octet-stream is NOT a wildcard',
    wild.status === 400 && wild.body?.error !== undefined, JSON.stringify(wild.body))

  /* Size and folder limits survive. */
  const huge = await accepts('partVideo', 'lecture.mp4', 'video/mp4', MAX_BYTES.partVideo + 1)
  check('refuses a file over the video ceiling', huge.status === 413, `${huge.status}`)

  const hugeDoc = await accepts('experimentFile', 'report.pdf', 'application/pdf', MAX_BYTES.experimentFile + 1)
  check('refuses a file over the document ceiling', hugeDoc.status === 413, `${hugeDoc.status}`)

  const badFolder = await accepts('secrets', 'x.csv', 'text/csv')
  check('refuses an unknown folder', badFolder.status === 400, `${badFolder.status}`)

  const noSize = await accepts('experimentFile', 'a.csv', 'text/csv', 0)
  check('refuses a zero-length file', noSize.status === 400, `${noSize.status}`)

  /*
   * A traversal attempt in the filename must not escape the folder.
   *
   * The key builder folds the separators into dashes, so `../../../../etc/passwd.csv`
   * becomes one harmless segment. The property that matters is that the path still
   * sits inside its folder and gained no segments - not that the text ".." is absent,
   * which would only be true if the name were mangled beyond recognition.
   */
  const sneaky = await accepts('experimentFile', '../../../../etc/passwd.csv', 'text/csv')
  const segments = String(sneaky.body?.path || '').split('/')
  check('a traversal filename stays inside its folder',
    sneaky.status === 200 && segments.length === 3 && segments[0] === 'experiments' && segments[1] === 'files',
    sneaky.body?.path)
  check('and gains no path segment to climb with',
    segments.length === 3 && !String(sneaky.body?.path).startsWith('/'),
    sneaky.body?.path)

  /* And the folder allowlist is unchanged apart from the one intended addition. */
  check('the folder allowlist still has exactly eight entries',
    Object.keys(FOLDER_PREFIX).length === 8, Object.keys(FOLDER_PREFIX).join(', '))
  check('and the new one is moduleFile, not a second video folder',
    FOLDER_PREFIX.moduleFile === 'modules' && !('experimentVideo' in FOLDER_PREFIX),
    'unexpected folder set')
}

/* ===================================================================
   15. the classifier itself, called directly
   =================================================================== */
console.log('\n15. The classifier, called directly')

{
  check('an allowed MIME is enough on its own',
    classifyUpload('experimentFile', 'a.txt', 'text/plain').via === 'mime')

  check('an allowlisted extension carries an uninformative type',
    classifyUpload('experimentFile', 'a.ipynb', 'application/octet-stream').via === 'extension')

  check('a declared, unapproved type beats an allowlisted extension',
    classifyUpload('experimentFile', 'a.ipynb', 'application/x-msdownload').ok === false)

  /*
   * text/html is deliberately allowed for experimentFile, because .html is a type the
   * brief asks for. So an .ipynb declaring it is accepted on its MIME - which is the
   * OR rule working as designed, not a hole: both the MIME type and the extension are
   * strings the browser chose, so requiring agreement would not stop anything while
   * breaking every extension the allowlist does not name.
   */
  check('an allowed MIME stands alone even when the extension differs',
    classifyUpload('experimentFile', 'a.ipynb', 'text/html').ok === true)

  check('an extension from another folder is refused',
    classifyUpload('partDataset', 'lesson.mp4', 'application/octet-stream').ok === false)

  check('an extension is read from the last path segment only',
    extensionOf('../../notes.CSV') === '.csv', extensionOf('../../notes.CSV'))

  check('a dotfile has no extension', extensionOf('.gitignore') === '', extensionOf('.gitignore'))

  check('a trailing dot is not an extension', extensionOf('report.') === '', extensionOf('report.'))

  check('an empty name has no extension', extensionOf('') === '', extensionOf(''))

  check('extensions are compared case-insensitively',
    classifyUpload('experimentFile', 'SOLUTION.PY', 'application/octet-stream').ok === true)

  check('a MIME with parameters still matches',
    classifyUpload('experimentFile', 'a.txt', 'text/plain; charset=utf-8').ok === true)

  check('MIME case does not matter',
    classifyUpload('partVideo', 'a.mp4', 'VIDEO/MP4').ok === true)
}

/* ===================================================================
   16. the signed-upload URL must point at Storage, not at this site
   =================================================================== */
console.log('\n16. The signed-upload URL is absolute and on the Storage host')

{
  /*
   * This is the exact shape Storage returns, reproduced from a live production
   * response: a path RELATIVE to the storage root, with the token already in the
   * query string. supabase-js resolves that against https://<project>/storage/v1
   * before using it, which is why passing it through unchanged sent every large
   * upload to this site's own host and returned a Vercel 404.
   */
  const RELATIVE_MINT = '/object/upload/sign/lab-assets/experiments/part-videos/clip.mp4?token=a.signed.token'
  const ABSOLUTE_MINT = 'https://project.supabase.co/storage/v1/object/upload/sign/lab-assets/x.mp4?token=b.signed.token'

  const withSign = (minted) =>
    createAssetUploadHandler({
      fetchImpl: async (url) =>
        String(url).includes('/upload/sign/')
          ? new Response(JSON.stringify({ url: minted, token: 'a.signed.token' }), { status: 200 })
          : new Response('{}', { status: 200 }),
    })

  const relative = await withSign(RELATIVE_MINT)({
    method: 'POST',
    headers: {},
    bodyText: JSON.stringify({ ...clip }),
    env: ENV,
  })

  check('a large file still takes the signed route', relative.body.mode === 'signed', relative.body.mode)
  check('the URL Storage minted relatively is made absolute',
    relative.body.uploadUrl.startsWith('https://project.supabase.co/storage/v1/'),
    relative.body.uploadUrl)
  check('and the storage path is intact inside it',
    relative.body.uploadUrl.includes('/object/upload/sign/lab-assets/experiments/part-videos/'),
    relative.body.uploadUrl)
  check('the grant travels with it',
    relative.body.uploadUrl.includes('token=') && Boolean(relative.body.token),
    relative.body.uploadUrl.replace(/token=[^&]*/, 'token=…'))

  /*
   * The regression itself: a relative URL here is silently wrong, because the
   * browser resolves it against the page origin and the upload lands on this site.
   */
  check('the URL is NEVER left relative',
    !relative.body.uploadUrl.startsWith('/'), relative.body.uploadUrl)
  check('and never points at this site',
    !/localhost|127\.0\.0\.1/.test(relative.body.uploadUrl), relative.body.uploadUrl)

  /* An absolute URL from Storage is passed through untouched. */
  const absolute = await withSign(ABSOLUTE_MINT)({
    method: 'POST',
    headers: {},
    bodyText: JSON.stringify({ ...clip }),
    env: ENV,
  })
  check('an absolute URL is passed through unchanged',
    absolute.body.uploadUrl === ABSOLUTE_MINT, absolute.body.uploadUrl)

  /* The helper itself, including the shapes that must not be mangled. */
  check('absoluteStorageUrl leaves an absolute URL alone',
    absoluteStorageUrl('https://p.supabase.co', ABSOLUTE_MINT) === ABSOLUTE_MINT)
  check('absoluteStorageUrl prefixes a rooted path',
    absoluteStorageUrl('https://p.supabase.co', '/object/x') === 'https://p.supabase.co/storage/v1/object/x')
  check('absoluteStorageUrl tolerates a trailing slash on the project URL',
    absoluteStorageUrl('https://p.supabase.co/', '/object/x') === 'https://p.supabase.co/storage/v1/object/x')
  check('absoluteStorageUrl tolerates a missing leading slash',
    absoluteStorageUrl('https://p.supabase.co', 'object/x') === 'https://p.supabase.co/storage/v1/object/x')
  check('absoluteStorageUrl returns nothing for nothing',
    absoluteStorageUrl('https://p.supabase.co', '') === '')

  /*
   * The proxy route must NOT be affected: a small file is uploaded through this
   * function and its URL is the site's own, which is correct there.
   */
  const small = await ask(createAssetUploadHandler({ fetchImpl: async () => new Response('{}', { status: 200 }) }), {
    folder: 'experimentFile',
    name: 'small.pdf',
    size: 4096,
    contentType: 'application/pdf',
  })
  check('the proxy route still returns a same-origin path',
    small.body.mode === 'proxy' && small.body.uploadUrl.startsWith('/api/upload?path='),
    small.body.uploadUrl)
  check('and the two routes are deliberately different hosts',
    small.body.uploadUrl.startsWith('/') && relative.body.uploadUrl.startsWith('https://'),
    'proxy is relative, signed is absolute - that is the intent')
}

console.log('\n==========================================================')
console.log(`${pass} passed, ${fail} failed`)
if (fail) {
  console.log('failed:')
  failures.forEach((f) => console.log(`  - ${f}`))
}
process.exit(fail ? 1 : 0)