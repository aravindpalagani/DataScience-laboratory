import { useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'

import ContentToolbar from '../components/ContentToolbar.jsx'
import EmptyState from '../components/EmptyState.jsx'
import ExperimentCarousel from '../components/ExperimentCarousel.jsx'
import Icon from '../components/Icon.jsx'
import SearchBar from '../components/SearchBar.jsx'
import { useAddedExperiments } from '../hooks/useAddedExperiments.js'
import { searchExperiments as filterExperiments } from '../data/experiments.js'
import { useContent, useExperiments } from '../store/ContentContext.jsx'
import { SUBJECT_SECTIONS } from '../store/platformStore.js'
import { matchesQuery } from '../lib/platform.js'
import LabPage from './LabPage.jsx'
import ModulesPage from './ModulesPage.jsx'
import ResourcesPage from './ResourcesPage.jsx'
import ShowcaseProjectsPage from './ShowcaseProjectsPage.jsx'
import ToolsPage from './ToolsPage.jsx'

/**
 * One section inside a subject.
 *
 * Data Science is a facade over the original laboratory: the experiment
 * catalogue, modules, tools, resources and lab pages are the same components
 * the site already shipped, only reached through the subject URL. Cloud
 * Computing has its own content block and its own professional empty states.
 */
export default function SubjectSectionPage() {
  const { subjectId, section } = useParams()
  const { getSubjectById, canEdit } = useContent()
  const subject = getSubjectById(subjectId)

  const meta = SUBJECT_SECTIONS.find((entry) => entry.id === section)
  if (!subject) return <Navigate to="/subjects" replace />
  if (!subject.published) return <Navigate to="/subjects" replace />
  if (!meta) return <Navigate to={`/subjects/${subject.id}`} replace />

  if (subject.id === 'data-science') {
    if (section === 'experiments') return <DataScienceExperiments />
    if (section === 'modules') return <ModulesPage />
    if (section === 'tools') return <ToolsPage />
    if (section === 'projects') return <ShowcaseProjectsPage fixedSubject="data-science" />
    if (section === 'resources') return <ResourcesPage />
    if (section === 'lab') return <LabPage />
  }

  if (section === 'projects') return <ShowcaseProjectsPage fixedSubject={subject.id} />

  return <SubjectEntryList subject={subject} meta={meta} />
}

/** The original catalogue, presented as a subject section. */
function DataScienceExperiments() {
  const EXPERIMENTS = useExperiments()
  const shortlist = useAddedExperiments()
  const { requestExperimentsManager, canEdit } = useContent()
  const [query, setQuery] = useState('')

  const results = useMemo(() => filterExperiments(EXPERIMENTS, query), [EXPERIMENTS, query])
  const terms = useMemo(
    () => query.trim().toLowerCase().split(/\s+/).filter(Boolean),
    [query],
  )

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <span className="badge badge--navy">
            <Icon name="flask" size={12} />
            Data Science &middot; Experiments
          </span>
          <h1 className="page-head__title">Laboratory experiments</h1>
          <p className="page-head__lead">
            Ten guided experiments with code, captured output, datasets and reference
            material. This is the original laboratory catalogue.
          </p>
        </div>
        {canEdit && (
          <button type="button" className="btn btn--primary btn--add" onClick={requestExperimentsManager}>
            <span className="btn__plus" aria-hidden="true">
              <Icon name="plus" size={15} strokeWidth={2.4} />
            </span>
            Manage
          </button>
        )}
      </div>

      <div className="home-hero">
        <SearchBar
          value={query}
          onChange={setQuery}
          resultCount={results.length}
          totalCount={EXPERIMENTS.length}
        />
      </div>

      {results.length > 0 ? (
        <ExperimentCarousel
          experiments={results}
          terms={terms}
          isAdded={(id) => shortlist.has(id)}
        />
      ) : (
        <EmptyState
          icon="search"
          title="No experiments match that search"
          text="Try a topic such as regression, pandas or visualisation, or search for a section name."
          action={
            <button type="button" className="btn" onClick={() => setQuery('')}>
              Clear search
            </button>
          }
        />
      )}
    </>
  )
}

/** A cloud section, rendered from that subject's own published entries. */
function SubjectEntryList({ subject, meta }) {
  const { canEdit } = useContent()
  const [query, setQuery] = useState('')
  const entries = subject.content?.[meta.id] || []

  const results = useMemo(
    () =>
      entries.filter((entry) =>
        matchesQuery(query, [entry.title, entry.description, entry.meta, entry.level, entry.type]),
      ),
    [entries, query],
  )

  const emptyCopy = {
    experiments:
      'No cloud experiments have been published. The subject team has not added laboratory work here yet.',
    modules:
      'No cloud modules have been published. Lecture notes and worksheets will appear once they are verified.',
    tools:
      'No cloud tools have been listed. Add the platforms, CLIs and services the subject actually uses.',
    resources:
      'No cloud resources have been published. Reference material and datasets are added by the subject team.',
    lab:
      'No lab guidance has been published for this subject. Setup notes and working practices will appear here.',
  }

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <span className="badge badge--navy">
            <Icon name={meta.icon} size={12} />
            {subject.name} &middot; {meta.label}
          </span>
          <h1 className="page-head__title">{meta.label}</h1>
          <p className="page-head__lead">{meta.description}</p>
        </div>
        <div className="page-head__actions">
          <Link className="btn btn--ghost" to={`/subjects/${subject.id}`}>
            <Icon name="arrowLeft" size={15} />
            Subject home
          </Link>
          {canEdit && (
            <Link
              className="btn btn--primary"
              to={`/developer?tab=subjects&subject=${subject.id}&section=${meta.id}`}
            >
              <Icon name="plus" size={15} />
              Manage content
            </Link>
          )}
        </div>
      </div>

      {entries.length > 0 && (
        <ContentToolbar
          query={query}
          onQueryChange={setQuery}
          placeholder={`Search ${meta.label.toLowerCase()}`}
          count={results.length}
          total={entries.length}
          onClear={() => setQuery('')}
        />
      )}

      {entries.length === 0 ? (
        <EmptyState
          icon={meta.icon}
          title={`No ${meta.label.toLowerCase()} published yet`}
          text={emptyCopy[meta.id]}
          action={
            canEdit ? (
              <Link
                className="btn btn--primary"
                to={`/developer?tab=subjects&subject=${subject.id}&section=${meta.id}`}
              >
                Add the first record
              </Link>
            ) : null
          }
        />
      ) : results.length === 0 ? (
        <EmptyState
          icon="search"
          title="No records match that search"
          text="Clear the search to see everything published in this section."
          action={
            <button type="button" className="btn" onClick={() => setQuery('')}>
              Clear search
            </button>
          }
        />
      ) : (
        <div className="platform-grid platform-grid--three">
          {results.map((entry) => {
            const external = /^https?:\/\//i.test(entry.url)
            const body = (
              <>
                <div className="platform-card__head">
                  <span className="platform-card__icon">
                    <Icon name={meta.icon} size={18} />
                  </span>
                  {entry.level && <span className="badge badge--navy">{entry.level}</span>}
                  {entry.type && <span className="chip">{entry.type}</span>}
                </div>
                <h2 className="platform-card__title">{entry.title}</h2>
                {entry.description && <p className="platform-card__text">{entry.description}</p>}
                <div className="platform-card__meta">
                  {entry.duration && (
                    <span>
                      <Icon name="clock" size={13} /> {entry.duration}
                    </span>
                  )}
                  {entry.meta && <span>{entry.meta}</span>}
                  {entry.url && (
                    <span className="platform-card__link">
                      {external ? 'External resource' : 'Open resource'}
                      <Icon name={external ? 'externalLink' : 'arrowRight'} size={13} />
                    </span>
                  )}
                </div>
              </>
            )

            return entry.url ? (
              external ? (
                <a
                  className="platform-card card card--hover card--pad"
                  key={entry.id}
                  href={entry.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {body}
                </a>
              ) : (
                <Link className="platform-card card card--hover card--pad" key={entry.id} to={entry.url}>
                  {body}
                </Link>
              )
            ) : (
              <article className="platform-card card card--pad" key={entry.id}>
                {body}
              </article>
            )
          })}
        </div>
      )}
    </>
  )
}
