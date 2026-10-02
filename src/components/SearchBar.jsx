import { useId } from 'react'
import Icon from './Icon.jsx'

/**
 * Real-time experiment search.
 *
 * Filtering itself happens in the parent (the catalogue owns the query), which
 * keeps this component a pure controlled input. The result count is announced
 * politely so a screen-reader user hears the list shrink as they type.
 */
export default function SearchBar({
  value,
  onChange,
  placeholder = 'Search Experiments...',
  resultCount,
  totalCount,
}) {
  const inputId = useId()
  const countId = useId()
  const hasQuery = value.trim().length > 0

  return (
    <div className="home-hero__search">
      <div className="search" role="search">
        <label className="visually-hidden" htmlFor={inputId}>
          Search experiments by title, topic or section
        </label>

        <input
          id={inputId}
          className="search__input"
          type="search"
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck="false"
          aria-describedby={countId}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            // Escape empties the field, matching the hint shown beneath it.
            if (event.key === 'Escape' && hasQuery) {
              event.preventDefault()
              onChange('')
            }
          }}
        />

        <span className="search__icon" aria-hidden="true">
          <Icon name="search" size={20} />
        </span>

        <button
          type="button"
          className={`search__clear${hasQuery ? ' is-visible' : ''}`}
          onClick={() => onChange('')}
          tabIndex={hasQuery ? 0 : -1}
          aria-hidden={!hasQuery}
          aria-label="Clear the experiment search"
        >
          <Icon name="close" size={16} />
        </button>
      </div>

      <div className="search__meta" id={countId} role="status" aria-live="polite">
        <span className="search__count">
          {hasQuery ? (
            <>
              <strong>{resultCount}</strong> of <strong>{totalCount}</strong> experiments
              match &ldquo;{value.trim()}&rdquo;
            </>
          ) : (
            <>
              <strong>{totalCount}</strong> experiments available
            </>
          )}
        </span>
        {hasQuery && (
          <span className="search__hint">
            Press <kbd className="kbd">Esc</kbd> to clear
          </span>
        )}
      </div>
    </div>
  )
}
