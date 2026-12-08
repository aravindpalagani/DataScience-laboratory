/**
 * The canonical upload endpoint.
 *
 *   POST   /api/upload?          { folder, name, size, contentType }  -> permission to write one file
 *   PUT    /api/upload/blob?path=...   the bytes                       -> forwarded to Storage
 *   DELETE /api/upload?path=...          the path                      -> object removed
 *   GET    /api/upload?config=moduleFile  the live size/type limits     -> public, read-only
 *
 * A Vercel serverless function. It owns the service-role key; the browser owns
 * neither that nor a publishable key that can write.
 *
 * The rules - which folders may be written, which content types are accepted, the
 * size ceilings, and the proxy-versus-signed decision - are all in
 * `server/assetUpload.js`, written once. This file only adapts Node's req/res to it,
 * and the Vite plugin adapts the other direction for `npm run dev`.
 *
 * Environment variables, identical to the ones `/api/content` needs:
 *
 *   SUPABASE_URL                 Project URL.
 *   SUPABASE_SERVICE_ROLE_KEY    Secret. Must be the service_role / secret key.
 *   ALLOWED_ORIGIN               Optional. Exact origin permitted.
 *   CONTENT_WRITE_TOKEN          Optional. Extra shared secret in x-content-write-token.
 */

import { createAssetUploadHandler } from '../server/assetUpload.js'

const handleAssetUpload = createAssetUploadHandler()

/*
 * Body parsing is turned off so the bytes can be read as a stream.
 *
 * This matters for two reasons: a part video is far too large for JSON, and
 * `bodyParser: false` is the documented way to get the untouched request stream on
 * Vercel. The 4 MB ceiling is enforced by the handler as well, because a platform
 * limit and an application limit should not be the same number.
 */
export const config = {
  api: {
    bodyParser: false,
    externalResolver: false,
  },
}

/** Reads the whole request into a Buffer, up to the proxy ceiling. */
async function readBody(req, limit) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > limit) {
      const error = new Error('payload_too_large')
      error.tooLarge = true
      throw error
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

export default async function handler(req, res) {
  const query = req.query || {}

  /*
   * The proxy body is capped here as well as in the handler, so an oversized
   * upload is refused before it is buffered rather than after.
   */
  const PROXY_LIMIT = 4 * 1024 * 1024
  let bodyText = ''
  let bodyBuffer = null

  try {
    if (req.method === 'PUT') {
      bodyBuffer = await readBody(req, PROXY_LIMIT + 1024)
    } else if (req.method === 'POST' && query.path === undefined) {
      bodyText = (await readBody(req, 64 * 1024)).toString('utf8')
    }
  } catch (error) {
    const tooLarge = error?.tooLarge === true
    res.setHeader('content-type', 'application/json')
    res.setHeader('cache-control', 'no-store')
    res.status(tooLarge ? 413 : 400).send(JSON.stringify({
      error: tooLarge ? 'too_large_for_proxy' : 'unreadable_body',
      message: tooLarge
        ? 'That file is too large to send through the server. Ask again to be given a direct upload slot.'
        : 'The request could not be read.',
    }))
    return
  }

  const result = await handleAssetUpload({
    method: req.method,
    headers: req.headers,
    query,
    bodyText,
    bodyBuffer,
    env: process.env,
  })

  res.setHeader('cache-control', 'no-store')
  res.setHeader('content-type', 'application/json')
  res.status(result.status).send(JSON.stringify(result.body))
}