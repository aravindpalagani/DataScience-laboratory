import { Link, Navigate, useParams } from 'react-router-dom'

import AnimatedCounter from '../components/AnimatedCounter.jsx'
import EmptyState from '../components/EmptyState.jsx'
import Icon from '../components/Icon.jsx'
import Stagger from '../components/Stagger.jsx'
import { useContent } from '../store/ContentContext.jsx'
import { SUBJECT_SECTIONS } from '../store/platformStore.js'

/**
 * One subject's dashboard.
 *
 * Every subject exposes the same six sections and counts its own records. No
 * section is borrowed from another subject: experiments and modules are filtered
 * by the subject id on each record, projects by their own subject, and tools,
 * resources and lab from the subject's content block.
 */
export default function SubjectDashboardPage() {
  const { subjectId } = useParams()
  const { getSubjectById, getSubjectCounts, canEdit } = useContent()

  const subject = getSubjectById(subjectId)
  if (!subject) return <Navigate to="/subjects" replace />
  if (!subject.published) return <Navigate to="/subjects" replace />

  const counts = getSubjectCounts(subject.id)
  const countFor = (sectionId) => counts[sectionId] ?? 0

  const firstSectionWithContent = SUBJECT_SECTIONS.find(
    (section) => (countFor(section.id) ?? 0) > 0,
  )
  const hasAnyContent = Object.values(counts).some((count) => count > 0)

  return (
    <>
      <section className={`subject-hero subject-hero--${subject.accent}`}>
        <div className="subject-hero__copy">
          <span className="badge badge--navy">
            <Icon name={subject.icon} size={12} />
            {subject.code || 'Subject'} &middot; Subject portal
            {!subject.published && ' · Draft'}
          </span>
          <h1 className="subject-hero__title">{subject.name}</h1>
          <p className="subject-hero__tagline">{subject.tagline}</p>
          <p className="subject-hero__description">{subject.description}</p>

          <div className="subject-hero__actions">
            {firstSectionWithContent ? (
              <Link
                className="btn btn--primary"
                to={`/subjects/${subject.id}/${firstSectionWithContent.id}`}
              >
                Start with {firstSectionWithContent.label.toLowerCase()}
                <Icon name="arrowRight" size={15} />
              </Link>
            ) : (
              <Link className="btn btn--primary" to={`/subjects/${subject.id}/lab`}>
                Open the lab
                <Icon name="arrowRight" size={15} />
              </Link>
            )}
            <Link className="btn btn--ghost" to="/subjects">
              All subjects
            </Link>
            {canEdit && (
              <Link
                className="btn btn--ghost"
                to={`/developer?tab=subjects&subject=${subject.id}`}
              >
                <Icon name="fileText" size={15} />
                Manage subject
              </Link>
            )}
          </div>
        </div>

        <aside className="subject-hero__aside" aria-label={`${subject.name} at a glance`}>
          <p className="subject-hero__aside-label">At a glance</p>
          <ul className="subject-hero__list">
            {(subject.highlights?.length
              ? subject.highlights
              : ['Content is published by the subject team.']
            ).map((highlight) => (
              <li key={highlight}>
                <Icon name="checkCircle" size={15} />
                {highlight}
              </li>
            ))}
          </ul>
          <dl className="subject-hero__facts">
            <div>
              <dt>Experiments</dt>
              <dd>
                <AnimatedCounter value={counts.experiments} />
              </dd>
            </div>
            <div>
              <dt>Modules</dt>
              <dd>
                <AnimatedCounter value={counts.modules} />
              </dd>
            </div>
            <div>
              <dt>Projects</dt>
              <dd>
                <AnimatedCounter value={counts.projects} />
              </dd>
            </div>
          </dl>
        </aside>
      </section>

      <section className="subject-sections" aria-labelledby="subject-sections-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Explore</span>
            <h2 className="section-heading__title" id="subject-sections-title">
              Six ways into {subject.name}
            </h2>
          </div>
        </div>

        <Stagger className="subject-section-grid">
          {SUBJECT_SECTIONS.map((section) => {
            const count = countFor(section.id)
            const empty = count === 0
            return (
              <Link
                key={section.id}
                to={`/subjects/${subject.id}/${section.id}`}
                className={`subject-section-card${empty ? ' subject-section-card--empty' : ''}`}
              >
                <span className="subject-section-card__icon">
                  <Icon name={section.icon} size={22} />
                </span>
                <span className="subject-section-card__body">
                  <span className="subject-section-card__title">{section.label}</span>
                  <span className="subject-section-card__text">{section.description}</span>
                  <span className="subject-section-card__meta">
                    {typeof count === 'number'
                      ? empty
                        ? 'Nothing published yet'
                        : `${count} ${count === 1 ? 'record' : 'records'}`
                      : 'Open section'}
                  </span>
                </span>
                <Icon name="chevronRight" size={17} className="subject-section-card__go" />
              </Link>
            )
          })}
        </Stagger>
      </section>

      {!hasAnyContent && (
        <EmptyState
          icon="layers"
          title={`${subject.name} has not published any material yet`}
          text="This is an independent subject space. Its experiments, modules, tools and resources will appear here once the subject team publishes them. Nothing has been copied from another subject."
          action={
            canEdit ? (
              <Link className="btn btn--primary" to={`/developer?tab=subjects&subject=${subject.id}`}>
                Publish the first record
              </Link>
            ) : null
          }
        />
      )}
    </>
  )
}
