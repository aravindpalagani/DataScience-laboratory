/**
 * The canonical write endpoint.
 *
 *   POST /api/content   { ...content document... }
 *
 * A Vercel serverless function. It owns the service-role key and performs the
 * upsert; the browser only ever holds the publishable key, which cannot write.
 *
 * Vercel provides `req`/`res`; everything they share with the dev server is done in
 * `server/contentWrite.js`, so the logic that decides whether a write is allowed is
 * written once and is the same code the test suites exercise.
 *
 * Environment variables - all server-side, all set in the Vercel project, none of
 * them reachable from the browser:
 *
 *   SUPABASE_URL                 Project URL.
 *   SUPABASE_SERVICE_ROLE_KEY    Secret. Bypasses RLS, so it must stay here.
 *   ALLOWED_ORIGIN               Optional. Exact origin permitted to POST.
 *   CONTENT_WRITE_TOKEN          Optional. Extra shared secret in x-content-write-token.
 */

import { createContentWriteHandler } from '../server/contentWrite.js'

const handleContentWrite = createContentWriteHandler()

/** Vercel body parsing is on by default, and the handler wants the raw text. */
export const config = {
  api: {
    bodyParser: { sizeLimit: '2mb' },
  },
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('allow', 'POST')
    res.status(405).end()
    return
  }

  const result = await handleContentWrite({
    method: req.method,
    headers: req.headers,
    bodyText: typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? null),
    env: process.env,
  })

  /*
   * A write response is never cached, and the payload is small. Saying so explicitly
   * means a misconfigured proxy cannot turn a save into a stale read.
   */
  res.setHeader('cache-control', 'no-store')
  res.setHeader('content-type', 'application/json')
  res.status(result.status).send(JSON.stringify(result.body))
}