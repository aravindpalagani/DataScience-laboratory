import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { useContent } from '../../store/ContentContext.jsx'
import { useFocusTrap } from '../../hooks/useFocusTrap.js'
import {
  approveAccessRequest,
  clearAccessProgress,
  confirmOtp,
  devAccessReady,
  loadAccessProgress,
  maskEmail,
  readRequestStatus,
  redeemAccessPin,
  rejectAccessRequest,
  requestOtp,
} from '../../lib/devAccess.js'
import Icon from '../Icon.jsx'

/**
 * Developer Mode access card.
 *
 * Replaces the old window.prompt. It is an in-page card built from the same
 * .dev-card / .dev-input / .btn / .badge classes the editor already uses, so it
 * reads as part of the existing product rather than a new surface.
 *
 * The flow is deliberately linear and every step is a separate server decision:
 *
 *   email -> one-time code -> request queued -> administrator approves ->
 *   PIN arrives by email -> PIN is exchanged for access
 *
 * Nothing here unlocks anything on its own. The final call is
 * redeemAccessPin(), which Postgres answers; a wrong, expired, rejected or
 * already-used PIN is refused there and cannot be worked around in the browser.
 *
 * There is exactly one way in. The earlier laboratory-PIN route has been
 * removed, so an address must be proven, the administrator must approve the
 * request, and the PIN that arrives by email is the only credential that opens
 * the editor. No owner shortcut and no PIN-first path exist.
 */

/** Steps, in order. Every one of them is a separate server decision. */
const STEP_EMAIL = 'email'
const STEP_OTP = 'otp'
const STEP_PENDING = 'pending'
const STEP_PIN = 'pin'
const STEP_REJECTED = 'rejected'

/** How often the pending step re-reads the request status. */
const POLL_MS = 12000

export default function DevAccessCard({ open, onClose }) {
  const { supabaseReady, completeDevUnlock } = useContent()

  const [step, setStep] = useState(STEP_EMAIL)
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [pin, setPin] = useState('')
  const [requestId, setRequestId] = useState(null)
  const [otpId, setOtpId] = useState(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const cardRef = useRef(null)
  const firstFieldRef = useRef(null)

  useFocusTrap(open, cardRef, onClose)

  /*
   * A refresh must not lose the flow, so the identifiers are restored from
   * storage. Only ids are stored - never a code or a PIN.
   */
  useEffect(() => {
    if (!open) return
    const saved = loadAccessProgress()
    if (!saved) return

    setEmail(saved.email ?? '')
    setRequestId(saved.requestId ?? null)
    setOtpId(saved.otpId ?? null)

    if (saved.status === 'otp' && saved.otpId) setStep(STEP_OTP)
    else if (saved.status === 'approved') setStep(STEP_PIN)
    else if (saved.status === 'rejected') setStep(STEP_REJECTED)
    else if (saved.requestId) setStep(STEP_PENDING)
  }, [open])

  /* Move focus into the card once it opens. */
  useEffect(() => {
    if (open) firstFieldRef.current?.focus()
  }, [open, step])

  /** Ends the flow and hands Developer Mode over to the normal editor. */
  const finish = useCallback(() => {
    setStep(STEP_EMAIL)
    setOtp('')
    setPin('')
    setError('')
    setMessage('')
    onClose()
  }, [onClose])

  const run = useCallback(async (work) => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await work()
    } catch (problem) {
      setError(problem?.message || 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }, [])

  /* ------------------------------------------------------------- step 1: email */

  const handleSendOtp = (event) => {
    event.preventDefault()
    run(async () => {
      const result = await requestOtp(email)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setOtpId(result.otpId)
      setStep(STEP_OTP)
      setMessage(`A six-digit code is on its way to ${result.masked}.`)
    })
  }

  /* -------------------------------------------------------------- step 2: code */

  const handleVerifyOtp = (event) => {
    event.preventDefault()
    run(async () => {
      /*
       * The otp_id is echoed back by the server on the first send so the
       * browser can address the code. If it is missing the code cannot be
       * checked, which is reported rather than silently ignored.
       */
      const result = await confirmOtp(otpId, otp, email)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setRequestId(result.requestId)
      setStep(STEP_PENDING)
    })
  }

  const handleResend = () => {
    run(async () => {
      const result = await requestOtp(email)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setOtpId(result.otpId)
      setOtp('')
      setMessage(`A new code is on its way to ${result.masked}.`)
    })
  }

  const handleChangeEmail = () => {
    clearAccessProgress()
    setOtp('')
    setRequestId(null)
    setOtpId(null)
    setError('')
    setMessage('')
    setStep(STEP_EMAIL)
  }

  /* ----------------------------------------------------------- step 3: pending */

  /*
   * Polls while the request is queued. Approval and rejection both arrive as a
   * state change here, so the user does not have to reload to find out.
   */
  useEffect(() => {
    if (!open || step !== STEP_PENDING || !requestId) return undefined

    let cancelled = false

    const check = async () => {
      const result = await readRequestStatus(requestId)
      if (cancelled || !result.ok) return

      if (result.status === 'approved') {
        setStep(STEP_PIN)
        setMessage('Approved. Check your email for your Developer Mode PIN.')
        return
      }
      if (result.status === 'rejected') {
        setStep(STEP_REJECTED)
      }
    }

    check()
    const timer = window.setInterval(check, POLL_MS)

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [open, step, requestId])

  /* -------------------------------------------------------------- step 4: PIN */

  const handleRedeem = (event) => {
    event.preventDefault()
    run(async () => {
      const result = await redeemAccessPin(requestId, pin)
      if (!result.ok) {
        setError(result.message)
        return
      }
      setPin('')
      clearAccessProgress()
      await completeDevUnlock()
      finish()
    })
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
            <span>Supabase is not configured, so access cannot be requested.</span>
          </div>
        )}

        {devAccessReady && (
          <p className="dev-hint" id="dev-access-desc" style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-600)' }}>
            {step === STEP_EMAIL && 'Prove your email address, then wait for the administrator to approve access.'}
            {step === STEP_OTP && 'Enter the six-digit code sent to your email.'}
            {step === STEP_PENDING && 'Your request is with the administrator.'}
            {step === STEP_PIN && 'Enter the PIN the administrator emailed to you.'}
            {step === STEP_REJECTED && 'This request was not approved.'}
          </p>
        )}

        <div className="dev-access__body">
          {/* ------------------------------------------------------ 1. email */}
          {step === STEP_EMAIL && (
            <form onSubmit={handleSendOtp} className="dev-stack" style={{ gap: 'var(--sp-3)' }}>
              <div className="dev-field dev-field--full">
                <label className="dev-label" htmlFor="dev-access-email">
                  Email address
                </label>
                <input
                  id="dev-access-email"
                  ref={firstFieldRef}
                  className={`dev-input${error ? ' is-invalid' : ''}`}
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  required
                  value={email}
                  aria-invalid={error ? true : undefined}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </div>

              <div className="dev-card__actions" style={{ justifyContent: 'flex-start' }}>
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={busy || !supabaseReady}
                >
                  <Icon name="inbox" size={16} />
                  {busy ? 'Sending…' : 'Send OTP'}
                </button>
              </div>
            </form>
          )}

          {/* -------------------------------------------------------- 2. otp */}
          {step === STEP_OTP && (
            <form onSubmit={handleVerifyOtp} className="dev-stack" style={{ gap: 'var(--sp-3)' }}>
              <div className="dev-field dev-field--full">
                <label className="dev-label" htmlFor="dev-access-otp">
                  One-time code
                </label>
                <input
                  id="dev-access-otp"
                  ref={firstFieldRef}
                  className={`dev-input dev-access__code${error ? ' is-invalid' : ''}`}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="000000"
                  required
                  value={otp}
                  aria-invalid={error ? true : undefined}
                  onChange={(event) => setOtp(event.target.value.replace(/\D/g, ''))}
                />
                <span className="dev-hint">Sent to {maskEmail(email)}.</span>
              </div>

              <div className="dev-card__actions" style={{ justifyContent: 'flex-start' }}>
                <button type="submit" className="btn btn--primary" disabled={busy || otp.length !== 6}>
                  <Icon name="check" size={16} />
                  {busy ? 'Verifying…' : 'Verify OTP'}
                </button>
                <button type="button" className="btn btn--ghost" onClick={handleResend} disabled={busy}>
                  Resend code
                </button>
                <button type="button" className="btn btn--ghost" onClick={handleChangeEmail} disabled={busy}>
                  Change email
                </button>
              </div>
            </form>
          )}

          {/* ---------------------------------------------------- 3. pending */}
          {step === STEP_PENDING && (
            <div className="dev-stack" style={{ gap: 'var(--sp-3)' }}>
              <div className="dev-status dev-status--warn" role="status">
                <Icon name="clock" size={16} />
                <span>
                  <strong>Request sent to admin</strong>
                  <br />
                  Check your email
                  <br />
                  Waiting for admin approval...
                </span>
              </div>

              <p className="dev-hint" style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-600)' }}>
                This page updates on its own. You will get a PIN by email once the administrator
                approves {maskEmail(email)}.
              </p>

              <div className="dev-card__actions" style={{ justifyContent: 'flex-start' }}>
                <button type="button" className="btn btn--ghost" onClick={handleChangeEmail}>
                  Use a different email
                </button>
              </div>
            </div>
          )}

          {/* -------------------------------------------------------- 4. pin */}
          {step === STEP_PIN && (
            <form onSubmit={handleRedeem} className="dev-stack" style={{ gap: 'var(--sp-3)' }}>
              <div className="dev-status dev-status--ok" role="status">
                <Icon name="checkCircle" size={16} />
                <span>Approved. Check your email for your Developer Mode PIN.</span>
              </div>

              <div className="dev-field dev-field--full">
                <label className="dev-label" htmlFor="dev-access-pin">
                  Developer Mode PIN
                </label>
                <input
                  id="dev-access-pin"
                  ref={firstFieldRef}
                  className={`dev-input${error ? ' is-invalid' : ''}`}
                  type="password"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  required
                  value={pin}
                  aria-invalid={error ? true : undefined}
                  onChange={(event) => setPin(event.target.value)}
                />
              </div>

              <div className="dev-card__actions" style={{ justifyContent: 'flex-start' }}>
                <button type="submit" className="btn btn--primary" disabled={busy}>
                  <Icon name="code" size={16} />
                  {busy ? 'Checking…' : 'Unlock Developer Mode'}
                </button>
                <button type="button" className="btn btn--ghost" onClick={handleChangeEmail} disabled={busy}>
                  Start over
                </button>
              </div>
            </form>
          )}

          {/* ---------------------------------------------------- rejected */}
          {step === STEP_REJECTED && (
            <div className="dev-stack" style={{ gap: 'var(--sp-3)' }}>
              <div className="dev-status dev-status--error" role="alert">
                <Icon name="alert" size={16} />
                <span>This access request was not approved.</span>
              </div>
              <div className="dev-card__actions" style={{ justifyContent: 'flex-start' }}>
                <button type="button" className="btn" onClick={handleChangeEmail}>
                  Request again
                </button>
              </div>
            </div>
          )}

          {/* -------------------------------------------------- shared notices */}
          {error && (
            <div className="dev-status dev-status--error" role="alert" style={{ marginTop: 'var(--sp-3)' }}>
              <Icon name="alert" size={16} />
              <span>{error}</span>
            </div>
          )}

          {message && !error && (
            <div className="dev-status" role="status" style={{ marginTop: 'var(--sp-3)' }}>
              <Icon name="info" size={16} />
              <span>{message}</span>
            </div>
          )}
        </div>

      </section>
    </div>,
    document.body,
  )
}

/** Exported for the admin list, which shares the same approve/reject contract. */
export { approveAccessRequest, rejectAccessRequest }
