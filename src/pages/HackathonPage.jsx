import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import ContentToolbar from '../components/ContentToolbar.jsx'
import EmptyState from '../components/EmptyState.jsx'
import Icon from '../components/Icon.jsx'
import Stagger from '../components/Stagger.jsx'
import { useTabIndicator } from '../hooks/useTabIndicator.js'
import { useContent } from '../store/ContentContext.jsx'
import { formatDateRange, matchesQuery, relativeDeadline } from '../lib/platform.js'
import { HACKATHON_PHASES } from '../store/platformStore.js'

/**
 * Hackathon portal.
 *
 * Tabs are the three lifecycle states the brief asks for. Counts are derived
 * from the published records, so an empty deployment shows honest zeros rather
 * than a demo event that does not exist.
 */
export default function HackathonPage() {
  const { publishedHackathons, canEdit } = useContent()
  const [phase, setPhase] = useState('all')
  const [query, setQuery] = useState('')
  const [tabsRef, tabIndicatorRef] = useTabIndicator(phase)

  const source = publishedHackathons

  const counts = useMemo(() => {
    const next = { all: source.length, upcoming: 0, ongoing: 0, completed: 0 }
    for (const event of source) next[event.phase] = (next[event.phase] || 0) + 1
    return next
  }, [source])

  const results = useMemo(
    () =>
      source
        .filter((event) => phase === 'all' || event.phase === phase)
        .filter((event) =>
          matchesQuery(query, [
            event.title,
            event.theme,
            event.summary,
            event.mode,
            event.location,
            event.problemStatements?.map((statement) => statement.title),
          ]),
        )
        .sort((a, b) => {
          const order = { ongoing: 0, upcoming: 1, completed: 2 }
          return (order[a.phase] ?? 3) - (order[b.phase] ?? 3) ||
            (a.startDate || '9999').localeCompare(b.startDate || '9999')
        }),
    [source, phase, query],
  )

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <span className="badge badge--navy">
            <Icon name="sparkles" size={12} />
            {source.length} {source.length === 1 ? 'hackathon' : 'hackathons'}
          </span>
          <h1 className="page-head__title">Hackathon</h1>
          <p className="page-head__lead">
            Build under pressure, work with a team and present a solution. Events, problem
            statements, registered teams and results are published here by the organisers.
          </p>
        </div>
        {canEdit && (
          <Link className="btn btn--primary" to="/developer?tab=hackathons">
            <Icon name="plus" size={15} />
            Manage hackathons
          </Link>
        )}
      </div>

      <div className="phase-tabs" role="tablist" aria-label="Hackathon status" ref={tabsRef}>
        <span className="tab-indicator tab-indicator--phase" aria-hidden="true" ref={tabIndicatorRef} />
        <button
          type="button"
          role="tab"
          aria-selected={phase === 'all'}
          className={`phase-tab${phase === 'all' ? ' is-active' : ''}`}
          onClick={() => setPhase('all')}
        >
          All <span className="phase-tab__count">{counts.all}</span>
        </button>
        {HACKATHON_PHASES.map((entry) => (
          <button
            key={entry.value}
            type="button"
            role="tab"
            aria-selected={phase === entry.value}
            className={`phase-tab${phase === entry.value ? ' is-active' : ''}`}
            onClick={() => setPhase(entry.value)}
          >
            {entry.label} <span className="phase-tab__count">{counts[entry.value] || 0}</span>
          </button>
        ))}
      </div>

      {source.length > 0 && (
        <ContentToolbar
          query={query}
          onQueryChange={setQuery}
          placeholder="Search hackathons or themes"
          count={results.length}
          total={source.length}
          onClear={() => {
            setQuery('')
            setPhase('all')
          }}
        />
      )}

      {source.length === 0 ? (
        <EmptyState
          icon="sparkles"
          title="No hackathons have been published yet"
          text="When the university opens its next event, its dates, problem statements and registration form will appear here. Nothing is shown until an organiser publishes a real event."
          action={
            canEdit ? (
              <Link className="btn btn--primary" to="/developer?tab=hackathons">
                Create the first hackathon
              </Link>
            ) : null
          }
        />
      ) : results.length === 0 ? (
        <EmptyState
          icon="search"
          title="No hackathons match those filters"
          text="Choose another status or clear the search."
          action={
            <button
              type="button"
              className="btn"
              onClick={() => {
                setQuery('')
                setPhase('all')
              }}
            >
              Clear filters
            </button>
          }
        />
      ) : (
        <Stagger className="hackathon-grid">
          {results.map((event) => (
            <article className="hackathon-card" key={event.id} data-pointer-card>
              <Link className="hackathon-card__media" to={`/hackathon/${event.id}`} tabIndex={-1} aria-hidden="true">
                {event.banner ? (
                  <img src={event.banner} alt="" loading="lazy" decoding="async" />
                ) : (
                  <span className="hackathon-card__placeholder">
                    <Icon name="sparkles" size={30} />
                  </span>
                )}
                <span className={`hackathon-phase hackathon-phase--${event.phase}`}>
                  {HACKATHON_PHASES.find((entry) => entry.value === event.phase)?.label}
                </span>
              </Link>

              <div className="hackathon-card__body">
                <div className="hackathon-card__meta">
                  <span>{formatDateRange(event.startDate, event.endDate)}</span>
                  <span>{event.mode}</span>
                  {!event.published && <span className="badge badge--gold">Draft</span>}
                </div>
                <h2 className="hackathon-card__title">
                  <Link to={`/hackathon/${event.id}`}>{event.title}</Link>
                </h2>
                {event.theme && <p className="hackathon-card__theme">{event.theme}</p>}
                <p className="hackathon-card__text">{event.summary}</p>

                <div className="hackathon-card__foot">
                  <span className="hackathon-card__deadline">
                    {event.registrationDeadline
                      ? `Registration: ${relativeDeadline(event.registrationDeadline)}`
                      : event.registrationEnabled
                        ? 'Registration open'
                        : 'Registration closed'}
                  </span>
                  <Link className="btn btn--link" to={`/hackathon/${event.id}`}>
                    Details
                    <Icon name="arrowRight" size={14} />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </Stagger>
      )}
    </>
  )
}
