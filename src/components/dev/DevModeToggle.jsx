import { useContent } from '../../store/ContentContext.jsx'
import Icon from '../Icon.jsx'

/**
 * Developer Mode toggle.
 *
 * Fixed in the bottom-right corner so it never displaces or reflows any existing
 * layout. It is the only developer affordance visible while the mode is OFF, and
 * it stays deliberately quiet: a small pill with a switch, icon-only on phones
 * so it cannot cover content on a small screen.
 *
 * The mode itself is persisted, so it stays off for students after a refresh.
 */
export default function DevModeToggle() {
  const { devMode, setDevMode, openDevAccess } = useContent()

  /*
   * Turning the mode off is always immediate. Turning it on opens the in-page
   * access card, which asks for an email and a one-time code before any PIN is
   * involved. There is deliberately no prompt() call anywhere in this path.
   */
  const handleToggle = () => {
    if (devMode) setDevMode(false)
    else openDevAccess()
  }

  return (
    <button
      type="button"
      className={`dev-toggle${devMode ? ' is-on' : ''}`}
      onClick={handleToggle}
      aria-pressed={devMode}
      title={devMode ? 'Turn Developer Mode off' : 'Turn Developer Mode on'}
    >
      <Icon name="code" size={16} />
      <span className="dev-toggle__switch" aria-hidden="true" />
      <span className="dev-toggle__label">Developer Mode</span>
      <span className="visually-hidden">
        {devMode ? 'Developer Mode is on. Editing controls are visible.' : 'Developer Mode is off.'}
      </span>
    </button>
  )
}