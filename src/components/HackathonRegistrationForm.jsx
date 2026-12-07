import { useState } from 'react'
import Icon from '../components/Icon.jsx'
import { useToast } from '../store/toast.jsx'

const EMPTY = {
  teamName: '',
  leaderName: '',
  email: '',
  phone: '',
  college: '',
  members: '',
  problemStatement: '',
  consent: false,
}

/**
 * Hackathon registration form.
 *
 * The form never pretends to have saved. It waits for the server's response and
 * displays the reference it returns, or the reason it could not be accepted.
 * Registrations are stored outside the public content document; see
 * server/hackathonRegistration.js and migration 003.
 */
export default function HackathonRegistrationForm({ hackathon, disabled, disabledReason }) {
  const toast = useToast()
  const [values, setValues] = useState(EMPTY)
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [fieldError, setFieldError] = useState('')

  const set = (key) => (event) => {
    setValues((current) => ({ ...current, [key]: event.target.value }))
    setError('')
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setFieldError('')

    if (!values.teamName.trim() || !values.leaderName.trim()) {
      setFieldError('Enter a team name and the team leader’s name.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email.trim())) {
      setFieldError('Enter a valid email address for the team leader.')
      return
    }
    if (!values.college.trim()) {
      setFieldError('Enter your college or university.')
      return
    }
    if (!values.consent) {
      setFieldError('Confirm that the team may be contacted about this event.')
      return
    }

    setSubmitting(true)
    try {
      const response = await fetch('/api/hackathon-registration', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          hackathonId: hackathon.id,
          teamName: values.teamName,
          leaderName: values.leaderName,
          email: values.email,
          phone: values.phone,
          college: values.college,
          members: values.members,
          problemStatement: values.problemStatement,
          consent: values.consent,
        }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok || !payload?.ok) {
        setError(payload?.message || 'Registration could not be saved. Please try again.')
        return
      }
      setResult(payload)
      setValues(EMPTY)
      toast.success('Hackathon registration received.')
    } catch {
      setError('The registration service could not be reached. Check the connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (result) {
    return (
      <div className="registration-success" role="status">
        <span className="registration-success__icon">
          <Icon name="checkCircle" size={28} />
        </span>
        <h3 className="registration-success__title">Registration received</h3>
        <p className="registration-success__text">
          Reference <strong className="mono">{result.reference}</strong>. The organisers will
          contact the team leader at the address provided.
        </p>
        <button type="button" className="btn btn--ghost" onClick={() => setResult(null)}>
          Register another team
        </button>
      </div>
    )
  }

  return (
    <form className="registration-form" onSubmit={submit} noValidate>
      <div className="registration-form__grid">
        <label className="registration-field">
          <span className="dev-label">Team name *</span>
          <input
            className="dev-input"
            value={values.teamName}
            onChange={set('teamName')}
            maxLength={80}
            autoComplete="organization"
            required
          />
        </label>
        <label className="registration-field">
          <span className="dev-label">Team leader *</span>
          <input
            className="dev-input"
            value={values.leaderName}
            onChange={set('leaderName')}
            maxLength={80}
            autoComplete="name"
            required
          />
        </label>
        <label className="registration-field">
          <span className="dev-label">Email *</span>
          <input
            className="dev-input"
            type="email"
            value={values.email}
            onChange={set('email')}
            maxLength={160}
            autoComplete="email"
            required
          />
        </label>
        <label className="registration-field">
          <span className="dev-label">Phone</span>
          <input
            className="dev-input"
            type="tel"
            value={values.phone}
            onChange={set('phone')}
            maxLength={30}
            autoComplete="tel"
          />
        </label>
        <label className="registration-field registration-field--full">
          <span className="dev-label">College or university *</span>
          <input
            className="dev-input"
            value={values.college}
            onChange={set('college')}
            maxLength={140}
            autoComplete="organization"
            required
          />
        </label>
        <label className="registration-field registration-field--full">
          <span className="dev-label">Other team members</span>
          <textarea
            className="dev-textarea"
            rows={3}
            value={values.members}
            onChange={set('members')}
            placeholder="One name per line, or separated by commas"
          />
        </label>
        {hackathon.problemStatements?.length > 0 && (
          <label className="registration-field registration-field--full">
            <span className="dev-label">Preferred problem statement</span>
            <select
              className="dev-select"
              value={values.problemStatement}
              onChange={set('problemStatement')}
            >
              <option value="">No preference</option>
              {hackathon.problemStatements.map((statement) => (
                <option key={statement.id} value={statement.title}>
                  {statement.title}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <label className="registration-consent">
        <input
          type="checkbox"
          checked={values.consent}
          onChange={(event) =>
            setValues((current) => ({ ...current, consent: event.target.checked }))
          }
        />
        <span>
          I confirm that the team may be contacted about this event, and that the details
          provided are accurate.
        </span>
      </label>

      {(fieldError || error) && (
        <p className="registration-error" role="alert">
          <Icon name="alert" size={16} />
          {fieldError || error}
        </p>
      )}

      <div className="registration-actions">
        <button
          type="submit"
          className="btn btn--primary"
          disabled={disabled || submitting}
        >
          {submitting ? 'Submitting…' : disabled ? 'Registration closed' : 'Register team'}
          {!submitting && !disabled && <Icon name="arrowRight" size={15} />}
        </button>
        {disabled && disabledReason && (
          <span className="registration-closed-note">{disabledReason}</span>
        )}
      </div>
    </form>
  )
}
