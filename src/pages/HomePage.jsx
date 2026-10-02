import { useCallback, useDeferredValue, useMemo, useState } from 'react'
import { searchExperiments as filterExperiments } from '../data/experiments.js'
import { useAddedExperiments } from '../hooks/useAddedExperiments.js'
import { useExperiments, useContent } from '../store/ContentContext.jsx'
import AddExperimentDrawer from '../components/AddExperimentDrawer.jsx'
import { DevBar } from '../components/dev/DevBar.jsx'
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
  const [drawerOpen, setDrawerOpen] = useState(false)
  const shortlist = useAddedExperiments()
  const { devMode, openDevPanel } = useContent()

  /*
   * Reads live content instead of the frozen RAW_EXPERIMENTS constant, so an
   * experiment added or removed in Developer Mode appears here immediately.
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

  const totalSections = useMemo(
    () => EXPERIMENTS.reduce((total, experiment) => total + experiment.sectionCount, 0),
    [],
  )

  const clearSearch = useCallback(() => setQuery(''), [])

  return (
    <>
      {/* Editing banner: only rendered while Developer Mode is on. */}
      {devMode && (
        <DevBar onOpen={openDevPanel}>
          <span className="dev-hint">
            {EXPERIMENTS.length} experiment{EXPERIMENTS.length === 1 ? '' : 's'} ·{' '}
            {shortlist.count} in your list
          </span>
        </DevBar>
      )}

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
          <div className="stat-strip" aria-label="Laboratory totals">
            <div className="stat">
              <span className="stat__value">{EXPERIMENTS.length}</span>
              <span className="stat__label">Experiments</span>
            </div>
            <div className="stat">
              <span className="stat__value">{totalSections}</span>
              <span className="stat__label">Sections</span>
            </div>
            <div className="stat">
              <span className="stat__value">{shortlist.count}</span>
              <span className="stat__label">In your list</span>
            </div>
            <div className="stat">
              <span className="stat__value">Python</span>
              <span className="stat__label">Language</span>
            </div>
          </div>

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

              <button
                type="button"
                className="btn btn--primary btn--add"
                onClick={() => setDrawerOpen(true)}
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

          <div className="home-aside__note">
            <p className="home-aside__note-title">
              <Icon name="info" size={14} />
              Placeholder content
            </p>
            <p>
              Student details, the subject code and all recordings are placeholders. Replace them
              in <code className="mono">src/config/site.js</code> and{' '}
              <code className="mono">src/data/experiments.js</code>.
            </p>
          </div>
        </aside>
      </div>

      <AddExperimentDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        shortlist={shortlist}
      />
    </>
  )
}
