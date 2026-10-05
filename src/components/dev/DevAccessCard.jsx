import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { useContent } from '../../store/ContentContext.jsx'
import { useFocusTrap } from '../../hooks/useFocusTrap.js'
import { verifyDevPin } from '../../lib/adminAuth.js'
import Icon from '../Icon.jsx'

/**
 * Developer Mode access card.
 *
 * Replaces the old window.prompt. It is an in-page card built from the same
 * .dev-card / .dev-input / .btn classes the editor already uses, so it reads as
 * part of the existing product rather than a new surface.
 *
 * The flow is a single question: is this the Developer Mode PIN?
 *
 *   PIN -> Developer Mode unlocked
 *
 * The PIN is never compared in browser code and never appears in the bundle.
 * verifyDevPin() asks Postgres, which owns the stored hash and the throttle
 * (ten guesses a minute), so a wrong PIN is refused by the database and cannot
 * be worked around here.
 *
 * There is exactly one way in, and it is the server's decision. completeDevUnlock()
 * performs no verification of its own and is only called once the database has
 * accepted the PIN.
 */

export default function DevAccessCard({ open, onClose, onUnlocked }) {
  const { supabaseReady, completeDevUnlock } = useContent()

  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const cardRef = useRef(null)
  const firstFieldRef = useRef(null)

  useFocusTrap(open, cardRef, onClose)

  /* -------------------------------------------------------------- unlock */

  const handleUnlock = async (event) => {
    event.preventDefault()

    const entered = pin.trim()
    if (!entered) {
      setError('Enter the PIN.')
      return
    }

    setBusy(true)
    setError('')

    try {
      const result = await verifyDevPin(entered)

      if (!result.ok || !result.pinAccepted) {
        setError(result.message || 'Incorrect PIN, or too many attempts. Wait a minute and try again.')
        setPin('')
        return
      }

      /*
       * Only reached once Postgres has accepted the PIN. completeDevUnlock()
       * hands the interface over; it deliberately verifies nothing itself.
       */
      setPin('')
      await completeDevUnlock()
      onClose()

      /*
       * Lets a caller that sent the visitor here carry on once access is
       * granted - which is how "+ ADD" opens the new-experiment editor after the
       * PIN is entered.
       *
       * Called only after a successful verification, so it cannot be used to skip
       * the PIN. It runs after onClose so the card is already gone. The wrong-PIN
       * path returns above and never reaches this, so the existing error message
       * and the server-side rate limiting are untouched.
       */
      onUnlocked?.()
    } catch (problem) {
      setError(problem?.message || 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  if (!open) return null

  /* ------------------------------------------------------------------ render */

  return createPortal(
    <div className="dev-access">
      <div
        className="dev-access__scrim"
        onClick={onClose}
        aria-hidden="true"
      />

      <section
        className="dev-card dev-access__card"
        ref={cardRef}
        role="dialog"
        aria-labelledby="dev-access-title"
        aria-describedby="dev-access-desc"
      >
        <div className="dev-card__head">
          <Icon name="code" size={16} />
          <h3 className="dev-card__title" id="dev-access-title">
            Developer Mode
          </h3>
          <button
            type="button"
            className="dev-access__close"
            onClick={onClose}
            aria-label="Close Developer Mode access"
          >
            <Icon name="close" size={16} />
          </button>
        </div>

        {!supabaseReady && (
          <div className="dev-status dev-status--error" role="alert">
            <Icon name="alert" size={16} />
            <span>Supabase is not configured, so the PIN cannot be verified.</span>
          </div>
        )}

        <p className="dev-hint" id="dev-access-desc" style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-600)' }}>
          Enter the Developer Mode PIN to unlock editing.
        </p>

        <form onSubmit={handleUnlock} className="dev-stack" style={{ gap: 'var(--sp-3)' }}>
          <div className="dev-field dev-field--full">
            <label className="dev-label" htmlFor="dev-access-pin">
              Developer Mode PIN
            </label>
            <input
              id="dev-access-pin"
              ref={firstFieldRef}
              className={`dev-input${error ? ' is-invalid' : ''}`}
              type="password"
              autoComplete="off"
              required
              value={pin}
              aria-invalid={error ? true : undefined}
              onChange={(event) => setPin(event.target.value)}
            />
          </div>

          <div className="dev-card__actions" style={{ justifyContent: 'flex-start' }}>
            <button type="submit" className="btn btn--primary" disabled={busy || !supabaseReady}>
              <Icon name="code" size={16} />
              {busy ? 'Checking…' : 'Unlock Developer Mode'}
            </button>
          </div>
        </form>

        {error && (
          <div className="dev-status dev-status--error" role="alert" style={{ marginTop: 'var(--sp-3)' }}>
            <Icon name="alert" size={16} />
            <span>{error}</span>
          </div>
        )}
      </section>
    </div>,
    document.body,
  )
}