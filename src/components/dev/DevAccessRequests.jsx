import { useCallback, useEffect, useState } from 'react'

import { useContent } from '../../store/ContentContext.jsx'
import {
  approveAccessRequest,
  listAccessRequests,
  rejectAccessRequest,
} from '../../lib/devAccess.js'
import Icon from '../Icon.jsx'

/**
 * Developer access requests, for the administrator.
 *
 * Rendered inside the Data tab and only while an administrator session exists,
 * so an ordinary visitor and an approved-but-not-signed-in editor never see it.
 * Reading the list is refused by Row Level Security unless is_admin() is true,
 * which is the same gate that protects the content table - the button being
 * visible is a convenience, not the control.
 *
 * Approving and rejecting are routed through the Edge Function rather than called
 * directly, because approval is what creates a PIN. Keeping that call server-side
 * means the PIN is generated, emailed and discarded without ever passing through
 * a browser or being returned by any callable function.
 */

const STATUS_BADGE = {
  pending: 'badge--gold',
  approved: 'badge--success',
  rejected: 'badge--red',
}

const STATUS_LABEL = {
  pending: 'Waiting',
  approved: 'Approved',
  rejected: 'Rejected',
}

/** "2 hours ago" style, so a queue is readable at a glance. */
function relativeTime(value) {
  if (!value) return ''
  const then = new Date(value).getTime()
  if (Number.isNaN(then)) return ''

  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000))
  if (seconds < 60) return 'just now'
  if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`
  if (seconds < 86400) return `${Math.round(seconds / 3600)} h ago`
  return `${Math.round(seconds / 86400)} d ago`
}

export default function DevAccessRequests() {
  const { isAdmin, supabaseReady } = useContent()

  const [requests, setRequests] = useState([])
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [note, setNote] = useState('')

  const refresh = useCallback(async () => {
    const result = await listAccessRequests()
    if (!result.ok) {
      setError(result.message)
      return
    }
    setError('')
    setRequests(result.requests)
  }, [])

  /*
   * Loaded once when the administrator arrives. Polling is deliberately not
   * added: this card is opened by a human who acts on what they see, and the
   * refresh button covers the case where someone else approved in the meantime.
   */
  useEffect(() => {
    if (isAdmin && supabaseReady) refresh()
  }, [isAdmin, supabaseReady, refresh])

  if (!isAdmin) return null

  const decide = async (request, action) => {
    setBusyId(request.id)
    setError('')
    setNote('')

    const result =
      action === 'approve'
        ? await approveAccessRequest(request.id)
        : await rejectAccessRequest(request.id)

    setBusyId(null)

    if (!result.ok) {
      setError(result.message)
      return
    }

    setNote(
      action === 'approve'
        ? `Approved ${request.email}. A PIN has been emailed to them.`
        : `Rejected ${request.email}.`,
    )
    refresh()
  }

  const pending = requests.filter((entry) => entry.status === 'pending')
  const decided = requests.filter((entry) => entry.status !== 'pending')

  return (
    <section className="dev-card" aria-label="Developer access requests">
      <div className="dev-card__head">
        <h3 className="dev-card__title">Developer access requests</h3>
        <span className={`badge ${pending.length ? 'badge--gold' : 'badge--navy'}`}>
          <span className="badge__dot" />
          {pending.length} waiting
        </span>
      </div>

      <p className="dev-hint" style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-600)' }}>
        Someone asking for Developer Mode proves their email with a one-time code first, so every
        request here comes from an address that person controls. Approving generates a PIN and emails
        it to them; you never see it and it is not stored in readable form.
      </p>

      {error && (
        <div className="dev-status dev-status--error" role="alert">
          <Icon name="alert" size={16} />
          <span>{error}</span>
        </div>
      )}

      {note && (
        <div className="dev-status dev-status--ok" role="status">
          <Icon name="checkCircle" size={16} />
          <span>{note}</span>
        </div>
      )}

      {!requests.length && !error && (
        <p className="dev-empty-note">No access requests yet.</p>
      )}

      {pending.length > 0 && (
        <ul className="dev-access__list" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {pending.map((entry) => (
            <li key={entry.id} className="dev-access__row">
              <div className="dev-access__who">
                <Icon name="user" size={16} />
                <div>
                  <strong>{entry.email}</strong>
                  <span className="dev-hint">{relativeTime(entry.created_at)}</span>
                </div>
              </div>

              <div className="dev-access__decision">
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={busyId === entry.id}
                  onClick={() => decide(entry, 'approve')}
                >
                  <Icon name="check" size={15} />
                  {busyId === entry.id ? 'Working…' : 'Approve'}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  disabled={busyId === entry.id}
                  onClick={() => decide(entry, 'reject')}
                >
                  <Icon name="close" size={15} />
                  Reject
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {decided.length > 0 && (
        <>
          <h4 className="dev-label" style={{ marginTop: 'var(--sp-4)' }}>
            Recent decisions
          </h4>
          <ul className="dev-access__list" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {decided.slice(0, 8).map((entry) => (
              <li key={entry.id} className="dev-access__row dev-access__row--settled">
                <span className="dev-access__who">
                  <Icon name="user" size={16} />
                  <span>{entry.email}</span>
                </span>
                <span className={`badge ${STATUS_BADGE[entry.status] || 'badge--navy'}`}>
                  {STATUS_LABEL[entry.status] || entry.status}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="dev-card__actions" style={{ justifyContent: 'flex-start' }}>
        <button type="button" className="btn btn--ghost" onClick={refresh}>
          <Icon name="clock" size={15} />
          Refresh
        </button>
      </div>
    </section>
  )
}