import Icon from './Icon.jsx'

/**
 * Search and filter bar shared by the new portals.
 *
 * One search field and any number of selects. The result count is announced
 * politely, and filters are never hidden behind a menu, so every control is a
 * single Tab stop away.
 */
export default function ContentToolbar({
  query,
  onQueryChange,
  placeholder = 'Search',
  filters = [],
  count,
  total,
  onClear,
}) {
  const hasFilters =
    Boolean(query) || filters.some((filter) => filter.value && filter.value !== 'all')

  return (
    <div className="platform-toolbar">
      <div className="search platform-toolbar__search">
        <Icon name="search" size={18} className="search__icon" />
        <input
          className="search__input"
          type="search"
          value={query}
          placeholder={placeholder}
          aria-label={placeholder}
          onChange={(event) => onQueryChange(event.target.value)}
        />
        {query && (
          <button
            type="button"
            className="search__clear is-visible"
            onClick={() => onQueryChange('')}
            aria-label="Clear search"
          >
            <Icon name="close" size={15} />
          </button>
        )}
      </div>

      {filters.map((filter) => (
        <label className="platform-filter" key={filter.label}>
          <span className="visually-hidden">{filter.label}</span>
          <select
            className="dev-select platform-filter__select"
            value={filter.value}
            onChange={(event) => filter.onChange(event.target.value)}
          >
            <option value="all">{filter.allLabel || `All ${filter.label.toLowerCase()}`}</option>
            {filter.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      ))}

      <div className="platform-toolbar__meta">
        {typeof count === 'number' && (
          <span className="search__count">
            <strong>{count}</strong>
            {typeof total === 'number' ? ` of ${total}` : ''} shown
          </span>
        )}
        {hasFilters && onClear && (
          <button type="button" className="btn btn--link" onClick={onClear}>
            Clear all
          </button>
        )}
      </div>
    </div>
  )
}
