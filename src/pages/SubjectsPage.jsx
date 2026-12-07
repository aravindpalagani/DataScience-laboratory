import { Link } from 'react-router-dom'

import ContentToolbar from '../components/ContentToolbar.jsx'
import EmptyState from '../components/EmptyState.jsx'
import Icon from '../components/Icon.jsx'
import { useContent } from '../store/ContentContext.jsx'
import { matchesQuery } from '../lib/platform.js'
import { SUBJECT_SECTIONS } from '../store/platformStore.js'
import { useMemo, useState } from 'react'

/**
 * Subject directory.
 *
 * The two academic subjects are real records in the content document, so a
 * developer can add a third without touching this page. Draft subjects are
 * visible in Developer Mode and hidden from visitors.
 */
export default function SubjectsPage() {
  const { publishedSubjects, experiments, modules, publishedProjects } = useContent()
  const [query, setQuery] = useState('')

  const visible = publishedSubjects

  const results = useMemo(
    () =>
      visible.filter((subject) =>
        matchesQuery(query, [
          subject.name,
          subject.code,
          subject.tagline,
          subject.description,
          subject.highlights,
        ]),
      ),
    [visible, query],
  )

  const countFor = (subject) => {
    if (subject.id === 'data-science') {
      return {
        experiments: experiments.length,
        modules: modules.length,
        projects: publishedProjects.filter((project) => project.subjectId === 'data-science').length,
      }
    }
    return Object.fromEntries(
      SUBJECT_SECTIONS.map((section) => [section.id, subject.content?.[section.id]?.length ?? 0]),
    )
  }

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <span className="badge badge--navy">
            <Icon name="grid" size={12} />
            {visible.length} {visible.length === 1 ? 'subject' : 'subjects'}
          </span>
          <h1 className="page-head__title">Subject portals</h1>
          <p className="page-head__lead">
            Each subject keeps its own experiments, modules, tools, projects and resources.
            Choose a subject to enter its laboratory.
          </p>
        </div>
      </div>

      <ContentToolbar
        query={query}
        onQueryChange={setQuery}
        placeholder="Search subjects"
        count={results.length}
        total={visible.length}
        onClear={() => setQuery('')}
      />

      {results.length === 0 ? (
        <EmptyState
          icon="grid"
          title={visible.length === 0 ? 'No subjects are published yet' : 'No subjects match that search'}
          text={
            visible.length === 0
              ? 'Subject portals appear here as soon as a developer publishes them.'
              : 'Try a subject name, code or topic. Draft subjects stay visible only in Developer Mode.'
          }
        />
      ) : (
        <div className="subject-grid">
          {results.map((subject) => {
            const counts = countFor(subject)
            return (
              <article className={`subject-card subject-card--${subject.accent}`} key={subject.id}>
                <div className="subject-card__head">
                  <span className="subject-card__mark">
                    <Icon name={subject.icon} size={24} />
                  </span>
                  <div className="subject-card__id">
                    <span className="subject-card__code">{subject.code || 'SUBJECT'}</span>
                    {!subject.published && <span className="badge badge--gold">Draft</span>}
                  </div>
                </div>

                <h2 className="subject-card__title">
                  <Link to={`/subjects/${subject.id}`}>{subject.name}</Link>
                </h2>
                <p className="subject-card__tagline">{subject.tagline || subject.description}</p>

                <div className="subject-card__sections" aria-label={`${subject.name} sections`}>
                  {SUBJECT_SECTIONS.map((section) => (
                    <Link
                      key={section.id}
                      to={`/subjects/${subject.id}/${section.id}`}
                      className="subject-card__section"
                    >
                      <Icon name={section.icon} size={14} />
                      <span>{section.label}</span>
                      {typeof counts[section.id] === 'number' && (
                        <span className="subject-card__count">{counts[section.id]}</span>
                      )}
                    </Link>
                  ))}
                </div>

                <div className="subject-card__foot">
                  <Link className="btn btn--primary" to={`/subjects/${subject.id}`}>
                    Enter subject
                    <Icon name="arrowRight" size={15} />
                  </Link>
                  <Link className="btn btn--ghost" to={`/subjects/${subject.id}/experiments`}>
                    Experiments
                  </Link>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </>
  )
}
