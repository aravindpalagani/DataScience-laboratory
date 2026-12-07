import Icon from '../Icon.jsx'

/**
 * Small repeatable editors used by the platform record forms.
 *
 * They keep the stored shape identical to the public model: a bullet list is an
 * array of strings, and a problem statement is `{ title, description }`. The
 * form never invents a different shape that then has to be converted.
 */

export function ScalarListEditor({ label, items = [], onChange, placeholder, hint }) {
  const rows = Array.isArray(items) ? items : []

  return (
    <div className="dev-field dev-field--full">
      <span className="dev-label">{label}</span>
      <div className="dev-lines">
        {rows.map((item, index) => (
          <div className="dev-line" key={index}>
            <input
              className="dev-input"
              value={item}
              placeholder={placeholder}
              aria-label={`${label} item ${index + 1}`}
              onChange={(event) => {
                const next = [...rows]
                next[index] = event.target.value
                onChange(next)
              }}
            />
            <button
              type="button"
              className="btn btn--ghost btn--icon"
              aria-label={`Remove ${label} item ${index + 1}`}
              onClick={() => onChange(rows.filter((_, i) => i !== index))}
            >
              <Icon name="close" size={15} />
            </button>
          </div>
        ))}
      </div>
      <div>
        <button
          type="button"
          className="btn"
          style={{ marginTop: 'var(--sp-2)' }}
          onClick={() => onChange([...rows, ''])}
        >
          <Icon name="plus" size={14} />
          Add item
        </button>
      </div>
      {hint && <span className="dev-hint">{hint}</span>}
    </div>
  )
}

export function ObjectListEditor({
  label,
  items = [],
  fields,
  blank,
  onChange,
  hint,
  titleKey = 'title',
}) {
  const rows = Array.isArray(items) ? items : []

  const update = (index, key, value) => {
    const next = rows.map((row, position) =>
      position === index ? { ...row, [key]: value } : row,
    )
    onChange(next)
  }

  const add = () => onChange([...rows, { ...blank }])

  return (
    <div className="dev-field dev-field--full">
      <span className="dev-label">{label}</span>

      {rows.length === 0 ? (
        <p className="dev-hint">None yet. Add the first one below.</p>
      ) : (
        <ol className="dev-object-list">
          {rows.map((row, index) => (
            <li className="dev-object" key={index}>
              <div className="dev-object__head">
                <span className="dev-object__number">{String(index + 1).padStart(2, '0')}</span>
                <strong className="dev-object__title">
                  {String(row?.[titleKey] || `Item ${index + 1}`)}
                </strong>
                <button
                  type="button"
                  className="btn btn--ghost btn--icon"
                  aria-label={`Remove ${label} item ${index + 1}`}
                  onClick={() => onChange(rows.filter((_, i) => i !== index))}
                >
                  <Icon name="trash" size={15} />
                </button>
              </div>

              <div className="dev-grid">
                {fields.map((field) => (
                  <div
                    className={`dev-field${field.full ? ' dev-field--full' : ''}`}
                    key={field.key}
                  >
                    <label className="dev-label" htmlFor={`${label}-${index}-${field.key}`}>
                      {field.label}
                    </label>
                    {field.type === 'textarea' ? (
                      <textarea
                        id={`${label}-${index}-${field.key}`}
                        className="dev-textarea"
                        rows={field.rows || 3}
                        value={row?.[field.key] ?? ''}
                        onChange={(event) => update(index, field.key, event.target.value)}
                      />
                    ) : field.type === 'select' ? (
                      <select
                        id={`${label}-${index}-${field.key}`}
                        className="dev-select"
                        value={row?.[field.key] ?? field.options[0]?.value}
                        onChange={(event) => update(index, field.key, event.target.value)}
                      >
                        {field.options.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id={`${label}-${index}-${field.key}`}
                        className="dev-input"
                        value={row?.[field.key] ?? ''}
                        onChange={(event) => update(index, field.key, event.target.value)}
                      />
                    )}
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ol>
      )}

      <div>
        <button type="button" className="btn" onClick={add} style={{ marginTop: 'var(--sp-2)' }}>
          <Icon name="plus" size={14} />
          Add {label.toLowerCase().replace(/s$/, '')}
        </button>
      </div>
      {hint && <span className="dev-hint">{hint}</span>}
    </div>
  )
}
