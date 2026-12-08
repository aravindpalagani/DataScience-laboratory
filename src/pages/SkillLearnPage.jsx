import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import ContentToolbar from '../components/ContentToolbar.jsx'
import EmptyState from '../components/EmptyState.jsx'
import Icon from '../components/Icon.jsx'
import Stagger from '../components/Stagger.jsx'
import { useContent } from '../store/ContentContext.jsx'
import { matchesQuery } from '../lib/platform.js'
import { LEARNING_LEVELS } from '../store/platformStore.js'

/** Skill Learn: paths, tutorials and practice, grouped by subject and level. */
export default function SkillLearnPage() {
  const { publishedLearningPaths, subjects, canEdit, getSubjectById } = useContent()
  const [query, setQuery] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [levelFilter, setLevelFilter] = useState('all')

  const source = publishedLearningPaths

  const paths = useMemo(
    () =>
      source
        .filter((path) => subjectFilter === 'all' || path.subjectId === subjectFilter)
        .filter((path) => levelFilter === 'all' || path.level === levelFilter)
        .filter((path) =>
          matchesQuery(query, [
            path.title,
            path.summary,
            path.description,
            path.steps?.map((step) => `${step.title} ${step.description}`),
          ]),
        )
        .sort((a, b) => Number(b.featured) - Number(a.featured) || a.title.localeCompare(b.title)),
    [source, subjectFilter, levelFilter, query],
  )

  const levelLabel = (level) => LEARNING_LEVELS.find((entry) => entry.value === level)?.label || level

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <span className="badge badge--navy">
            <Icon name="book" size={12} />
            {source.length} {source.length === 1 ? 'path' : 'paths'}
          </span>
          <h1 className="page-head__title">Skill Learn</h1>
          <p className="page-head__lead">
            Structured learning paths built from laboratory experiments, official
            documentation and practice tasks. Follow a path in order, or take the step
            that fills the gap you have today.
          </p>
        </div>
        {canEdit && (
          <Link className="btn btn--primary" to="/developer?tab=paths">
            <Icon name="plus" size={15} />
            Manage paths
          </Link>
        )}
      </div>

      {source.length > 0 && (
        <ContentToolbar
          query={query}
          onQueryChange={setQuery}
          placeholder="Search skills, topics or tools"
          count={paths.length}
          total={source.length}
          onClear={() => {
            setQuery('')
            setSubjectFilter('all')
            setLevelFilter('all')
          }}
          filters={[
            {
              label: 'Subject',
              value: subjectFilter,
              onChange: setSubjectFilter,
              options: subjects
                .filter((subject) => subject.published)
                .map((subject) => ({ value: subject.id, label: subject.name })),
            },
            {
              label: 'Level',
              value: levelFilter,
              onChange: setLevelFilter,
              options: LEARNING_LEVELS,
            },
          ]}
        />
      )}

      {source.length === 0 ? (
        <EmptyState
          icon="book"
          title="No learning paths have been published yet"
          text="Learning paths are published by the subject team. A path mixes lessons, official documentation, laboratory experiments and practice tasks."
          action={
            canEdit ? (
              <Link className="btn btn--primary" to="/developer?tab=paths">
                Create the first path
              </Link>
            ) : null
          }
        />
      ) : paths.length === 0 ? (
        <EmptyState
          icon="search"
          title="No paths match those filters"
          text="Try another subject or level, or clear the search."
          action={
            <button
              type="button"
              className="btn"
              onClick={() => {
                setQuery('')
                setSubjectFilter('all')
                setLevelFilter('all')
              }}
            >
              Clear filters
            </button>
          }
        />
      ) : (
        <Stagger className="path-grid">
          {paths.map((path) => {
            const practice = path.steps.filter((step) => step.type === 'practice').length
            return (
              <article className="path-card" key={path.id} data-pointer-card>
                <div className="path-card__head">
                  <span className="path-card__icon">
                    <Icon name={path.icon} size={22} />
                  </span>
                  <div className="path-card__badges">
                    <span className={`level-badge level-badge--${path.level}`}>{levelLabel(path.level)}</span>
                    {!path.published && <span className="badge badge--gold">Draft</span>}
                  </div>
                </div>
                <p className="path-card__subject">{getSubjectById(path.subjectId)?.name || 'Subject'}</p>
                <h2 className="path-card__title">
                  <Link to={`/skill-learn/${path.id}`}>{path.title}</Link>
                </h2>
                <p className="path-card__text">{path.summary}</p>
                <div className="path-card__meta">
                  <span>
                    <Icon name="listOrdered" size={14} />
                    {path.steps.length} steps
                  </span>
                  {practice > 0 && (
                    <span>
                      <Icon name="flask" size={14} />
                      {practice} practice
                    </span>
                  )}
                  {path.duration && (
                    <span>
                      <Icon name="clock" size={14} />
                      {path.duration}
                    </span>
                  )}
                </div>
                <div className="path-card__foot">
                  <Link className="btn btn--primary" to={`/skill-learn/${path.id}`}>
                    Open path
                    <Icon name="arrowRight" size={15} />
                  </Link>
                </div>
              </article>
            )
          })}
        </Stagger>
      )}
    </>
  )
}
