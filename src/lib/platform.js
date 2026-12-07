/** Shared formatting and matching for the platform portals. */

export function formatDate(value, fallback = '') {
  if (!value) return fallback
  const date = new Date(`${value}T00:00:00`)
  if (!Number.isFinite(date.getTime())) return fallback
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export function formatDateRange(start, end) {
  if (start && end) return `${formatDate(start)} – ${formatDate(end)}`
  if (start) return `From ${formatDate(start)}`
  if (end) return `Until ${formatDate(end)}`
  return 'Dates to be announced'
}

export function daysUntil(value, today = new Date()) {
  if (!value) return null
  const end = new Date(`${value}T23:59:59`)
  if (!Number.isFinite(end.getTime())) return null
  return Math.ceil((end.getTime() - today.getTime()) / 86_400_000)
}

export function relativeDeadline(value, today = new Date()) {
  const days = daysUntil(value, today)
  if (days === null) return ''
  if (days < 0) return 'Deadline passed'
  if (days === 0) return 'Deadline today'
  if (days === 1) return '1 day left'
  return `${days} days left`
}

/** Case-insensitive match across a set of fields, ignoring empty values. */
export function matchesQuery(query, fields) {
  const needle = String(query || '').trim().toLowerCase()
  if (!needle) return true
  return fields
    .filter(Boolean)
    .map((field) => (Array.isArray(field) ? field.join(' ') : String(field)))
    .join(' ')
    .toLowerCase()
    .includes(needle)
}

export function searchFields(record, keys) {
  return keys.map((key) => record?.[key])
}
