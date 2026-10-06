import { useCallback, useDeferredValue, useMemo, useState } from 'react'
import { searchExperiments as filterExperiments } from '../data/experiments.js'
import { useAddedExperiments } from '../hooks/useAddedExperiments.js'
import { useExperiments, useContent } from '../store/ContentContext.jsx'
import ExperimentCard from '../components/ExperimentCard.jsx'
import Icon from '../components/Icon.jsx'
import SearchBar from '../components/SearchBar.jsx'
import StudentIdCard from '../components/StudentIdCard.jsx'
import UniversityHeaderCard from '../components/UniversityHeaderCard.jsx'

/**
 * Laboratory dashboard.
 *
 * Reading order matches the brief: university header, search, the experiment
 * catalogue, then the student card. On desktop the student card is lifted into
 * a sticky right-hand rail by CSS alone - the markup is never duplicated.
 */
export default function HomePage() {
  const [query, setQuery] = useState('')
  const shortlist = useAddedExperiments()
  const { requestExperimentsManager } = useContent()

  /*
   * Reads live content instead of the frozen RAW_EXPERIMENTS constant, so an
   * experiment added or removed in the editor appears here immediately.
   */
  const EXPERIMENTS = useExperiments()

  // Keeps typing responsive: the input updates immediately, the (potentially
  // larger) filter pass is allowed to settle behind it.
  const deferredQuery = useDeferredValue(query)

  const results = useMemo(
    () => filterExperiments(EXPERIMENTS, deferredQuery),
    [EXPERIMENTS, deferredQuery],
  )
  const terms = useMemo(
    () => deferredQuery.trim().toLowerCase().split(/\s+/).filter(Boolean),
    [deferredQuery],
  )

  const clearSearch = useCallback(() => setQuery(''), [])

  return (
    <>
      {/* ---------------------------------------------- university header card */}
      <div className="home-hero">
        <UniversityHeaderCard />
        <SearchBar
          value={query}
          onChange={setQuery}
          resultCount={results.length}
          totalCount={EXPERIMENTS.length}
        />
      </div>

      {/* ------------------------------------------- content + student card */}
      <div className="home-body">
        <div className="home-main">
          {/* ------------------------------------------ experiments + ADD */}
          <section id="experiments" aria-labelledby="experiments-title">
            <div className="experiments-head">
              <div className="experiments-head__label">
                <h2 className="experiments-head__title" id="experiments-title">
                  Experiments
                </h2>
                <span className="badge badge--navy">
                  <Icon name="flask" size={12} />
                  {results.length} of {EXPERIMENTS.length}
                </span>
              </div>

              {/*
                "+ ADD" manages the catalogue; it never creates anything itself.

                One click opens the management list - every existing experiment with
                Edit and Delete on its row - and creating a new experiment is a
                separate, explicit step from inside that list. That is the whole
                reason this button does not create: a single click on a "+" is too
                easy to make by accident, and an accidental experiment would be
                published to every visitor the moment it was made.
              */}
              <button
                type="button"
                className="btn btn--primary btn--add"
                onClick={requestExperimentsManager}
              >
                <span className="btn__plus" aria-hidden="true">
                  <Icon name="plus" size={15} strokeWidth={2.4} />
                </span>
                Add
              </button>
            </div>

            {results.length > 0 ? (
              <div className="exp-grid" style={{ marginTop: 'var(--sp-4)' }}>
                {results.map((experiment) => (
                  <ExperimentCard
                    key={experiment.id}
                    experiment={experiment}
                    terms={terms}
                    isAdded={shortlist.has(experiment.id)}
                  />
                ))}
              </div>
            ) : (
              <div className="empty" style={{ marginTop: 'var(--sp-4)' }}>
                <span className="empty__icon">
                  <Icon name="search" size={24} />
                </span>
                <h3 className="empty__title">No experiments match that search</h3>
                <p className="empty__text">
                  Try a topic such as <strong>regression</strong>, <strong>pandas</strong> or{' '}
                  <strong>visualisation</strong>, or search for a section name.
                </p>
                <button type="button" className="btn" onClick={clearSearch}>
                  <Icon name="close" size={15} />
                  Clear search
                </button>
              </div>
            )}
          </section>
        </div>

        {/* ---------------------------------------------- student ID card */}
        <aside className="home-aside" id="student" aria-label="Student identification">
          <StudentIdCard />
        </aside>
      </div>
    </>
  )
}
