import { Link, Navigate, useParams } from 'react-router-dom'

import Icon from '../components/Icon.jsx'
import Stagger from '../components/Stagger.jsx'
import { useContent } from '../store/ContentContext.jsx'
import { LEARNING_LEVELS } from '../store/platformStore.js'

const STEP_TYPES = {
  lesson: { label: 'Lesson', icon: 'book' },
  practice: { label: 'Practice', icon: 'flask' },
  project: { label: 'Project', icon: 'grid' },
  resource: { label: 'Resource', icon: 'link' },
}

/** One learning path, in the order its author published it. */
export default function LearningPathPage() {
  const { pathId } = useParams()
  const { learningPaths, getSubjectById, canEdit } = useContent()
  const path = learningPaths.find((entry) => entry.id === pathId)

  if (!path || !path.published) {
    return <Navigate to="/skill-learn" replace />
  }

  const subject = getSubjectById(path.subjectId)
  const level = LEARNING_LEVELS.find((entry) => entry.value === path.level)?.label || path.level
  const practiceCount = path.steps.filter((step) => step.type === 'practice').length

  return (
    <>
      <div className="path-hero">
        <div className="path-hero__copy">
          <span className="badge badge--navy">
            <Icon name={path.icon} size={12} />
            {subject?.name || 'Skill Learn'} &middot; Learning path
          </span>
          <h1 className="path-hero__title">{path.title}</h1>
          <p className="path-hero__summary">{path.summary}</p>
          <div className="path-hero__badges">
            <span className={`level-badge level-badge--${path.level}`}>{level}</span>
            {path.duration && (
              <span className="chip">
                <Icon name="clock" size={13} /> {path.duration}
              </span>
            )}
            <span className="chip">
              <Icon name="listOrdered" size={13} /> {path.steps.length} steps
            </span>
            {practiceCount > 0 && (
              <span className="chip">
                <Icon name="flask" size={13} /> {practiceCount} practice
              </span>
            )}
          </div>
          {path.description && <p className="path-hero__description">{path.description}</p>}
        </div>
        <div className="path-hero__aside">
          <Link className="btn btn--ghost" to="/skill-learn">
            <Icon name="arrowLeft" size={15} />
            All paths
          </Link>
          {canEdit && (
            <Link className="btn btn--ghost" to="/developer?tab=paths">
              <Icon name="fileText" size={15} />
              Manage path
            </Link>
          )}
        </div>
      </div>

      <section className="path-steps" aria-labelledby="path-steps-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Path outline</span>
            <h2 className="section-heading__title" id="path-steps-title">
              Work through the path
            </h2>
          </div>
        </div>

        {path.steps.length === 0 ? (
          <p className="detail-block__empty">This path does not have any published steps yet.</p>
        ) : (
          <Stagger as="ol" className="path-step-list">
            {path.steps.map((step, index) => {
              const type = STEP_TYPES[step.type] || STEP_TYPES.lesson
              const external = /^https?:\/\//i.test(step.url)
              return (
                <li className="path-step" key={step.id}>
                  <span className="path-step__index">{String(index + 1).padStart(2, '0')}</span>
                  <div className="path-step__card">
                    <div className="path-step__head">
                      <span className={`path-step__type path-step__type--${step.type}`}>
                        <Icon name={type.icon} size={13} />
                        {type.label}
                      </span>
                      {step.duration && <span className="path-step__duration">{step.duration}</span>}
                    </div>
                    <h3 className="path-step__title">{step.title}</h3>
                    {step.description && <p className="path-step__text">{step.description}</p>}
                    {step.url ? (
                      external ? (
                        <a
                          className="btn btn--ghost path-step__action"
                          href={step.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Open resource
                          <Icon name="externalLink" size={14} />
                        </a>
                      ) : (
                        <Link className="btn btn--ghost path-step__action" to={step.url}>
                          Open in this portal
                          <Icon name="arrowRight" size={14} />
                        </Link>
                      )
                    ) : (
                      <span className="path-step__task">
                        <Icon name="checkCircle" size={14} />
                        Practice task with no external link required
                      </span>
                    )}
                  </div>
                </li>
              )
            })}
          </Stagger>
        )}
      </section>

      <p className="path-note">
        <Icon name="info" size={15} />
        Progress is not recorded because this portal has no learner sign-in. Treat the outline
        as a checklist and keep your own notes alongside the experiments.
      </p>
    </>
  )
}
