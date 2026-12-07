/**
 * Export hackathon registrations from the server side.
 *
 * Registration records contain personal data and the deployed site deliberately
 * never exposes them to a browser. Run this script from a trusted machine with
 * the Supabase service-role key in the environment:
 *
 *   SUPABASE_URL=https://<project>.supabase.co \
 *   SUPABASE_SERVICE_ROLE_KEY=<secret> \
 *   node scripts/export-registrations.mjs
 *
 * The script reads `.env.local` and `.env` when they exist, so local use can rely
 * on the same file as the app. It writes a CSV to the working directory and prints
 * only the row count and file name - never the key, and never a record.
 *
 * Do not deploy this script as a serverless function and do not put the key in a
 * VITE_* variable. It exists so an organiser can retrieve the private list without
 * the public site gaining a read route.
 */

import { existsSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

for (const file of ['.env.local', '.env']) {
  if (!existsSync(file)) continue
  try {
    process.loadEnvFile(file)
  } catch {
    /* An unreadable env file is not fatal; explicit environment values still work. */
  }
}

const projectUrl = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '')
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const table = 'hackathon_registrations'
const pageSize = 1000

if (!projectUrl || !serviceKey) {
  console.error(
    'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.\n' +
      'Set both on this machine - never in a VITE_* variable - then run again.',
  )
  process.exit(1)
}

const destination = resolve(
  process.argv[2] ||
    `hackathon-registrations-${new Date().toISOString().slice(0, 10)}.csv`,
)

const columns = [
  'id',
  'hackathon_id',
  'hackathon_title',
  'team_name',
  'leader_name',
  'email',
  'phone',
  'college',
  'members',
  'problem_statement',
  'status',
  'created_at',
]

function csvCell(value) {
  if (Array.isArray(value)) value = value.join('; ')
  return `"${String(value ?? '').replace(/"/g, '""')}"`
}

async function readPage(offset) {
  const endpoint =
    `${projectUrl}/rest/v1/${table}` +
    `?select=${columns.join(',')}` +
    `&order=created_at.desc&limit=${pageSize}&offset=${offset}`
  const response = await fetch(endpoint, {
    headers: {
      apikey: serviceKey,
      authorization: `Bearer ${serviceKey}`,
      accept: 'application/json',
      'range-unit': 'items',
    },
  })
  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`Supabase returned HTTP ${response.status}: ${detail.slice(0, 300)}`)
  }
  const rows = await response.json()
  if (!Array.isArray(rows)) throw new Error('Supabase did not return a row list.')
  return rows
}

const rows = []
for (let offset = 0; ; offset += pageSize) {
  const page = await readPage(offset)
  rows.push(...page)
  if (page.length < pageSize) break
}

const lines = [columns.map(csvCell).join(',')]
for (const row of rows) lines.push(columns.map((column) => csvCell(row[column])).join(','))

writeFileSync(destination, `${lines.join('\r\n')}\r\n`, 'utf8')
console.log(`Exported ${rows.length} registration${rows.length === 1 ? '' : 's'} to ${destination}.`)
console.log('The file contains personal data. Store it securely and delete it when it is no longer needed.')
