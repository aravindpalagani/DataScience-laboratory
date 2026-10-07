import { Navigate, useParams } from 'react-router-dom'
import { useExperiment, useContent } from '../store/ContentContext.jsx'
import useResolvedExperiment from '../hooks/useResolvedExperiment.js'
import { overviewPath } from '../components/ContextBar.jsx'
import HoverVideoPreview from '../components/HoverVideoPreview.jsx'
import Icon from '../components/Icon.jsx'
import RoutePending from '../components/RoutePending.jsx'
import { Link } from 'react-router-dom'

/**
 * Experiment introduction view.
 *
 * Left: the ~10 second preview, which plays on hover and rewinds on leave.
 * Right: the experiment name with a compact facts panel.
 * Below: a full-width OVERVIEW control that carries the student forward.
 */
export default function ExperimentPreviewPage() {
  const { experimentId } = useParams()
  const { experiment, pending } = useResolvedExperiment(experimentId)

  /* Same cold-load guard as the other two experiment routes. */
  if (pending) return <RoutePending label="Loading this experiment" />
  if (!experiment) return <Navigate to="/not-found" replace />

  const { overview } = experiment

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <span className="badge badge--red">{experiment.displayNumber}</span>
          <h1 className="page-head__title">{experiment.shortName}</h1>
          <p className="page-head__lead">{experiment.tagline}</p>
        </div>
      </div>

      <div className="split">
        <HoverVideoPreview
          sources={experiment.previewSources}
          poster={experiment.previewPoster}
          title={experiment.experimentName}
        />

        <div className="name-panel">
          <p className="name-panel__label">
            <Icon name="flask" size={14} />
            Experiment name
          </p>
          <p className="name-panel__value">{experiment.experimentName}</p>

          <div className="name-panel__meta">
            <span className="badge badge--navy">
              <Icon name="layers" size={12} />
              {experiment.sectionCount} sections
            </span>
            <span className="badge badge--gold">
              <Icon name="clock" size={12} />
              10s preview
            </span>
            {experiment.tags.slice(0, 2).map((tag) => (
              <span className="chip" key={tag}>
                {tag}
              </span>
            ))}
          </div>

          <dl className="name-panel__facts">
            <div className="name-panel__fact">
              <dt>Dataset</dt>
              <dd className="mono">{overview.dataset.name}</dd>
            </div>
            <div className="name-panel__fact">
              <dt>Toolchain</dt>
              <dd>{overview.tools.slice(0, 3).join(', ')}</dd>
            </div>
            <div className="name-panel__fact">
              <dt>Sections</dt>
              <dd>
                {experiment.sections.map((section) => section.sectionLetter).join(' ')}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* ------------------------------------------- the OVERVIEW transition */}
      <Link className="overview-cta" to={overviewPath(experiment.id)}>
        <span className="overview-cta__text">
          <span className="overview-cta__title">Overview</span>
          <span className="overview-cta__sub">
            Read the aim, the dataset and every section of this experiment
          </span>
        </span>
        <span className="overview-cta__icon" aria-hidden="true">
          <Icon name="arrowRight" size={20} />
        </span>
      </Link>

      <section className="card card--pad" style={{ marginTop: 'var(--sp-6)' }}>
        <div className="card__head">
          <h2 className="card__title">At a glance</h2>
          <span className="badge badge--navy">{experiment.displayNumber}</span>
        </div>
        <ul className="rich__list">
          {overview.highlights.slice(0, 4).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </>
  )
}
