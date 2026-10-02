import { useState } from 'react'
import { ADMIN_EMAIL } from '../../lib/adminAuth.js'
import { useContent } from '../../store/ContentContext.jsx'
import Icon from '../Icon.jsx'

/**
 * Administrator sign-in.
 *
 * Rendered only inside Developer Mode, and only while the PIN has been accepted
 * but no session exists. The PIN unlocks the interface; this session is what
 * Row Level Security checks before a write reaches the database, so the two are
 * genuinely different gates.
 *
 * Uses the existing .dev-* classes so it reads as part of the panel rather than
 * as a new design. Nothing here is visible to a normal visitor.
 */
export default function AdminSignIn() {
  const { signIn, session, signOut } = useContent()
  const [email, setEmail] = useState(ADMIN_EMAIL)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (session?.user) {
    return (
      <section className="dev-card" aria-label="Administrator session">
        <div className="dev-card__head">
          <h3 className="dev-card__title">Administrator</h3>
          <span className="badge badge--success">
            <span className="badge__dot" />
            Signed in
          </span>
        </div>

        <p className="dev-hint" style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-600)' }}>
          Signed in as <strong>{session.user.email}</strong>. Saves are authorised by Supabase and
          recorded against this address.
        </p>

        <div className="dev-card__actions" style={{ justifyContent: 'flex-start' }}>
          <button type="button" className="btn btn--ghost" onClick={signOut}>
            <Icon name="close" size={15} />
            Sign out
          </button>
        </div>
      </section>
    )
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')

    if (!email.trim() || !password) {
      setError('Enter the administrator email and password.')
      return
    }

    setBusy(true)
    const result = await signIn(email, password)
    setBusy(false)

    if (!result.ok) setError(result.message)
    else setPassword('')
  }

  return (
    <section className="dev-card" aria-label="Administrator sign-in">
      <div className="dev-card__head">
        <h3 className="dev-card__title">Sign in to save</h3>
        <span className="badge badge--red">Step 2 of 2</span>
      </div>

      <p className="dev-hint" style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-600)' }}>
        The PIN unlocked Developer Mode. Supabase still needs to know who is writing, so sign in
        once with the administrator account. Browsing and editing work without it; only saving is
        blocked.
      </p>

      <form onSubmit={handleSubmit} className="dev-stack" style={{ gap: 'var(--sp-3)' }}>
        <div className="dev-field dev-field--full">
          <label className="dev-label" htmlFor="dev-signin-email">
            Administrator email
          </label>
          <input
            id="dev-signin-email"
            className="dev-input"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>

        <div className="dev-field dev-field--full">
          <label className="dev-label" htmlFor="dev-signin-password">
            Password
          </label>
          <input
            id="dev-signin-password"
            className={`dev-input${error ? ' is-invalid' : ''}`}
            type="password"
            autoComplete="current-password"
            value={password}
            aria-invalid={error ? true : undefined}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>

        {error && (
          <span className="dev-hint dev-hint--error" role="alert">
            {error}
          </span>
        )}

        <div className="dev-card__actions" style={{ justifyContent: 'flex-start' }}>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            <Icon name="check" size={16} />
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </div>
      </form>
    </section>
  )
}