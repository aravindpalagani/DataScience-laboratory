import { useCallback, useDeferredValue, useMemo, useState } from 'react'
import { searchExperiments as filterExperiments } from '../data/experiments.js'
import { useAddedExperiments } from '../hooks/useAddedExperiments.js'
import { useExperiments, useContent } from '../store/ContentContext.jsx'
import ExperimentCarousel from '../components/ExperimentCarousel.jsx'
import HeroSection from '../components/HeroSection.jsx'
import Icon from '../components/Icon.jsx'
import SearchBar from '../components/SearchBar.jsx'

/**
 * Laboratory dashboard.
 *
 * Reading order: hero (copy + the existing student card), search, then the
 * experiment catalogue. The student card lives in the hero's right column on
 * desktop and stacks directly below the hero copy on smaller screens.
 */
export default function HomePage() {
  const [query, setQuery] = useState('')
  const shortlist = useAddedExperiments()
  const { requestExperimentsManager, modules } = useContent()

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
      {/* ---------------------------------------------- hero section */}
      <HeroSection
        experimentCount={EXPERIMENTS.length}
        moduleCount={modules.length}
      />

      {/* ---------------------------------------------- search */}
      <div className="home-hero">
        <SearchBar
          value={query}
          onChange={setQuery}
          resultCount={results.length}
          totalCount={EXPERIMENTS.length}
        />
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

          {/* Manages the catalogue. It does not create anything by itself. */}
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
          <ExperimentCarousel
            experiments={results}
            terms={terms}
            isAdded={(id) => shortlist.has(id)}
          />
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
    </>
  )
}
