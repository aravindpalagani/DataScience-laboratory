import { Link } from 'react-router-dom'
import { useExperiments } from '../store/ContentContext.jsx'
import { experimentPath } from '../components/ContextBar.jsx'
import Icon from '../components/Icon.jsx'

export default function NotFoundPage() {
  // Offer the nearest real destination rather than a dead end.
  const experiments = useExperiments()
  const suggestion = experiments[0]

  return (
    <div className="notfound">
      <p className="notfound__code" aria-hidden="true">
        404
      </p>
      <h1 className="notfound__title">This page is not in the laboratory record</h1>
      <p className="notfound__text">
        The address you followed does not match any experiment, preview or section in the
        Data Science Laboratory portal.
      </p>

      <div className="name-panel__meta" style={{ justifyContent: 'center' }}>
        <Link className="btn" to="/">
          <Icon name="home" size={16} />
          Back to dashboard
        </Link>
        {suggestion && (
          <Link className="btn btn--primary" to={experimentPath(suggestion.id)}>
            Open {suggestion.displayNumber}
            <Icon name="arrowRight" size={16} />
          </Link>
        )}
      </div>
    </div>
  )
}
