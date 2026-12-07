/**
 * Hackathon registration endpoint.
 *
 *   POST /api/hackathon-registration     Public form
 *   GET  /api/hackathon-registration     Local development only; 403 in production
 *
 * See server/hackathonRegistration.js. The table and its RLS policy are created
 * by supabase/migrations/003_platform.sql.
 */

import { createHackathonRegistrationHandler } from '../server/hackathonRegistration.js'

const handleRegistration = createHackathonRegistrationHandler()

export default async function handler(req, res) {
  let bodyText = ''
  if (req.method === 'POST') {
    if (typeof req.body === 'string') {
      bodyText = req.body
    } else if (req.body && typeof req.body === 'object') {
      bodyText = JSON.stringify(req.body)
    } else {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      bodyText = Buffer.concat(chunks).toString('utf8')
    }
  }

  const result = await handleRegistration({
    method: req.method,
    url: req.url,
    headers: req.headers || {},
    bodyText,
    env: process.env,
  })

  res.statusCode = result.status
  res.setHeader('content-type', 'application/json')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(result.body))
}
