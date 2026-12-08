import { useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'

import EmptyState from '../components/EmptyState.jsx'
import ExperimentCarousel from '../components/ExperimentCarousel.jsx'
import Icon from '../components/Icon.jsx'
import SearchBar from '../components/SearchBar.jsx'
import SubjectSectionEntries from '../components/SubjectSectionEntries.jsx'
import { useAddedExperiments } from '../hooks/useAddedExperiments.js'
import { searchExperiments as filterExperiments } from '../data/experiments.js'
import { useContent } from '../store/ContentContext.jsx'
import { SUBJECT_SECTIONS } from '../store/platformStore.js'
import ModulesPage from './ModulesPage.jsx'
import ShowcaseProjectsPage from './ShowcaseProjectsPage.jsx'

/**
 * One section inside a subject.
 *
 * Every subject goes through the same six branches. Experiments, modules and
 * projects read the shared collections filtered by the subject id on each
 * record; tools, resources and lab read the subject's own entries. There is no
 * branch for a named subject, so a new subject gets the complete workflow from
 * the moment it is created.
 */
export default function SubjectSectionPage() {
  const { subjectId, section } = useParams()
  const { getSubjectById } = useContent()
  const subject = getSubjectById(subjectId)

  const meta = SUBJECT_SECTIONS.find((entry) => entry.id === section)
  if (!subject) return <Navigate to="/subjects" replace />
  if (!subject.published) return <Navigate to="/subjects" replace />
  if (!meta) return <Navigate to={`/subjects/${subject.id}`} replace />

  if (section === 'experiments') return <SubjectExperiments subject={subject} />
  if (section === 'modules') return <ModulesPage subject={subject} />
  if (section === 'projects') return <ShowcaseProjectsPage fixedSubject={subject.id} />

  return <SubjectSectionEntries subject={subject} section={meta} />
}

/** The experiment catalogue for one subject. */
function SubjectExperiments({ subject }) {
  const { experimentsForSubject, requestExperimentsManager, canEdit } = useContent()
  const EXPERIMENTS = experimentsForSubject(subject.id)
  const shortlist = useAddedExperiments()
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
            {subject.name} &middot; Experiments
          </span>
          <h1 className="page-head__title">Laboratory experiments</h1>
          <p className="page-head__lead">
            {EXPERIMENTS.length === 0
              ? `No experiments have been published for ${subject.name} yet.`
              : `${EXPERIMENTS.length} guided ${
                  EXPERIMENTS.length === 1 ? 'experiment' : 'experiments'
                } with code, captured output, datasets and reference material.`}
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            className="btn btn--primary btn--add"
            onClick={() => requestExperimentsManager(subject.id)}
          >
            <span className="btn__plus" aria-hidden="true">
              <Icon name="plus" size={15} strokeWidth={2.4} />
            </span>
            Manage
          </button>
        )}
      </div>

      {EXPERIMENTS.length === 0 ? (
        <EmptyState
          icon="flask"
          title={`No ${subject.name} experiments published yet`}
          text="Experiments added to this subject appear here with their own code, datasets and results. Nothing is copied from another subject."
          action={
            canEdit ? (
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => requestExperimentsManager(subject.id)}
              >
                <Icon name="plus" size={15} />
                Add the first experiment
              </button>
            ) : (
              <Link className="btn btn--ghost" to={`/subjects/${subject.id}`}>
                Subject home
              </Link>
            )
          }
        />
      ) : (
        <>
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
      )}
    </>
  )
}
