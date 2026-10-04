import { useId } from 'react'

/** Labelled text input. */
export function TextField({
  id: idProp,
  label,
  value,
  onChange,
  placeholder,
  hint,
  type = 'text',
  full,
  error,
}) {
  const generatedId = useId()
  /*
   * A stable id may be supplied. Repeated rows - one per session - can then be
   * addressed and labelled deterministically, instead of only by React's
   * internal counter, which changes when a row is added or removed.
   */
  const id = idProp || generatedId
  const hintId = `${id}-hint`
  const errorId = `${id}-error`

  return (
    <div className={`dev-field${full ? ' dev-field--full' : ''}`}>
      <label className="dev-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className={`dev-input${error ? ' is-invalid' : ''}`}
        type={type}
        value={value ?? ''}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : hint ? hintId : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {error ? (
        <span className="dev-hint dev-hint--error" id={errorId}>
          {error}
        </span>
      ) : (
        hint && (
          <span className="dev-hint" id={hintId}>
            {hint}
          </span>
        )
      )}
    </div>
  )
}

/** Multi-line input with an optional fixed height for prose. */
export function TextAreaField({
  id: idProp,
  label,
  value,
  onChange,
  placeholder,
  hint,
  rows = 4,
  full = true,
}) {
  const generatedId = useId()
  const id = idProp || generatedId
  return (
    <div className={`dev-field${full ? ' dev-field--full' : ''}`}>
      <label className="dev-label" htmlFor={id}>
        {label}
      </label>
      <textarea
        id={id}
        className="dev-textarea"
        rows={rows}
        value={value ?? ''}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint && <span className="dev-hint">{hint}</span>}
    </div>
  )
}

/**
 * Code input.
 *
 * Uses a plain textarea rather than adding an editor dependency: it preserves
 * indentation exactly, needs no extra bundle weight, and the read-only view
 * already reuses the project's Prism highlighter. There is no character limit.
 */
export function CodeField({ label, value, onChange, fileName, onFileNameChange, language, onLanguageChange, hint }) {
  const id = useId()
  return (
    <div className="dev-field dev-field--full">
      <label className="dev-label" htmlFor={id}>
        {label}
      </label>

      <textarea
        id={id}
        className="dev-textarea dev-textarea--code"
        rows={16}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        value={value ?? ''}
        placeholder={'# Paste the complete code here\n# Indentation is preserved exactly'}
        onChange={(event) => onChange(event.target.value)}
      />

      <div className="dev-grid" style={{ marginTop: 'var(--sp-2)' }}>
        {fileName !== undefined && (
          <TextField
            label="File name (optional)"
            value={fileName}
            onChange={onFileNameChange}
            placeholder="01_eda.py"
          />
        )}
        {onLanguageChange && (
          <div className="dev-field">
            <label className="dev-label" htmlFor={`${id}-lang`}>
              Language
            </label>
            <select
              id={`${id}-lang`}
              className="dev-select"
              value={language ?? 'python'}
              onChange={(event) => onLanguageChange(event.target.value)}
            >
              <option value="python">Python</option>
              <option value="bash">Shell / Bash</option>
            </select>
          </div>
        )}
      </div>

      <span className="dev-hint">
        {hint || 'Any length. Use the Tab key or the code block’s scrollbar for long listings.'}
      </span>
    </div>
  )
}

/**
 * Editor for a list of short strings (bullet lists, tags, takeaways).
 * Each row is independently editable and removable.
 */
export function StringListField({ label, items, onChange, placeholder, hint }) {
  const id = useId()
  const rows = items ?? []

  const update = (index, value) => {
    const next = [...rows]
    next[index] = value
    onChange(next)
  }

  const remove = (index) => onChange(rows.filter((_, i) => i !== index))

  const add = () => onChange([...rows, ''])

  return (
    <div className="dev-field dev-field--full">
      <span className="dev-label" id={`${id}-label`}>
        {label}
      </span>

      <div className="dev-lines" role="group" aria-labelledby={`${id}-label`}>
        {rows.map((item, index) => (
          <div className="dev-line" key={index}>
            <input
              className="dev-input"
              value={item}
              placeholder={placeholder}
              aria-label={`${label} item ${index + 1}`}
              onChange={(event) => update(index, event.target.value)}
            />
            <button
              type="button"
              className="btn btn--ghost btn--icon"
              onClick={() => remove(index)}
              aria-label={`Remove item ${index + 1}`}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        ))}
      </div>

      <div>
        <button type="button" className="btn" onClick={add} style={{ marginTop: 'var(--sp-2)' }}>
          + Add item
        </button>
      </div>

      {hint && <span className="dev-hint">{hint}</span>}
    </div>
  )
}

/** Select built from a fixed option list. */
export function SelectField({ label, value, onChange, options, hint, full }) {
  const id = useId()
  return (
    <div className={`dev-field${full ? ' dev-field--full' : ''}`}>
      <label className="dev-label" htmlFor={id}>
        {label}
      </label>
      <select id={id} className="dev-select" value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {hint && <span className="dev-hint">{hint}</span>}
    </div>
  )
}