import Icon from './Icon.jsx'

/**
 * The empty state every portal uses when it has no published records.
 *
 * An empty catalogue is described as empty, never filled with a placeholder
 * record. `action` is optional and is only offered when something useful can be
 * done - for example opening Developer Mode to publish the first record.
 */
export default function EmptyState({
  icon = 'inbox',
  title,
  text,
  action = null,
  compact = false,
}) {
  return (
    <div className={`empty${compact ? ' empty--compact' : ''}`}>
      <span className="empty__icon">
        <Icon name={icon} size={24} />
      </span>
      <h3 className="empty__title">{title}</h3>
      {text && <p className="empty__text">{text}</p>}
      {action}
    </div>
  )
}
