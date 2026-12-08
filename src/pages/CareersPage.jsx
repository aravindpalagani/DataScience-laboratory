import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import ContentToolbar from '../components/ContentToolbar.jsx'
import EmptyState from '../components/EmptyState.jsx'
import Icon from '../components/Icon.jsx'
import Stagger from '../components/Stagger.jsx'
import { useContent } from '../store/ContentContext.jsx'
import { formatDate, matchesQuery, relativeDeadline } from '../lib/platform.js'
import { CAREER_TYPES, WORK_MODES, isCareerExpired } from '../store/platformStore.js'

/**
 * Careers portal.
 *
 * Expired records are not hidden. They keep their page and their record, carry a
 * clear EXPIRED badge, and lose the apply action, which is more useful than a
 * link that silently 404s.
 */
export default function CareersPage() {
  const { publishedCareers, canEdit } = useContent()
  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [modeFilter, setModeFilter] = useState('all')
  const [showExpired, setShowExpired] = useState(true)

  const source = publishedCareers
  const expiredCount = source.filter((career) => isCareerExpired(career)).length

  const results = useMemo(
    () =>
      source
        .filter((career) => typeFilter === 'all' || career.type === typeFilter)
        .filter((career) => modeFilter === 'all' || career.workMode === modeFilter)
        .filter((career) => showExpired || !isCareerExpired(career))
        .filter((career) =>
          matchesQuery(query, [
            career.title,
            career.company,
            career.location,
            career.skills,
            career.eligibility,
            career.description,
          ]),
        )
        .sort((a, b) => {
          const aExpired = isCareerExpired(a)
          const bExpired = isCareerExpired(b)
          if (aExpired !== bExpired) return aExpired ? 1 : -1
          return (a.deadline || '9999').localeCompare(b.deadline || '9999')
        }),
    [source, typeFilter, modeFilter, showExpired, query],
  )

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <span className="badge badge--navy">
            <Icon name="briefcase" size={12} />
            {source.length} {source.length === 1 ? 'opportunity' : 'opportunities'}
          </span>
          <h1 className="page-head__title">Careers</h1>
          <p className="page-head__lead">
            Internships and jobs published for MBU students. Every listing states its
            eligibility, location, work mode and deadline, and links to the official
            application page.
          </p>
        </div>
        {canEdit && (
          <Link className="btn btn--primary" to="/developer?tab=careers">
            <Icon name="plus" size={15} />
            Manage careers
          </Link>
        )}
      </div>

      {source.length > 0 && (
        <>
          <ContentToolbar
            query={query}
            onQueryChange={setQuery}
            placeholder="Search role, company, skill or location"
            count={results.length}
            total={source.length}
            onClear={() => {
              setQuery('')
              setTypeFilter('all')
              setModeFilter('all')
              setShowExpired(true)
            }}
            filters={[
              { label: 'Type', value: typeFilter, onChange: setTypeFilter, options: CAREER_TYPES },
              { label: 'Work mode', value: modeFilter, onChange: setModeFilter, options: WORK_MODES },
            ]}
          />
          {expiredCount > 0 && (
            <div className="expired-toggle">
              <label>
                <input
                  type="checkbox"
                  checked={showExpired}
                  onChange={(event) => setShowExpired(event.target.checked)}
                />
                Show {expiredCount} expired {expiredCount === 1 ? 'listing' : 'listings'}
              </label>
            </div>
          )}
        </>
      )}

      {source.length === 0 ? (
        <EmptyState
          icon="briefcase"
          title="No careers have been published yet"
          text="Verified internships and jobs will appear here once the university publishes them. No sample or expired listings are used to fill the page."
          action={
            canEdit ? (
              <Link className="btn btn--primary" to="/developer?tab=careers">
                Publish the first opportunity
              </Link>
            ) : null
          }
        />
      ) : results.length === 0 ? (
        <EmptyState
          icon="search"
          title="No opportunities match those filters"
          text="Try a different role, type or work mode, or clear the search."
          action={
            <button
              type="button"
              className="btn"
              onClick={() => {
                setQuery('')
                setTypeFilter('all')
                setModeFilter('all')
                setShowExpired(true)
              }}
            >
              Clear filters
            </button>
          }
        />
      ) : (
        <Stagger className="career-grid">
          {results.map((career) => {
            const expired = isCareerExpired(career)
            return (
              <article
                className={`career-card${expired ? ' career-card--expired' : ''}`}
                key={career.id}
                data-pointer-card
              >
                <div className="career-card__head">
                  <span className="career-card__company">{career.company}</span>
                  <div className="career-card__badges">
                    <span className="chip">{career.type}</span>
                    {expired && <span className="badge badge--red">Expired</span>}
                    {!career.published && <span className="badge badge--gold">Draft</span>}
                  </div>
                </div>

                <h2 className="career-card__title">
                  <Link to={`/careers/${career.id}`}>{career.title}</Link>
                </h2>

                <div className="career-card__meta">
                  <span>
                    <Icon name="mapPin" size={14} />
                    {career.location}
                  </span>
                  <span>
                    <Icon name="home" size={14} />
                    {career.workMode}
                  </span>
                  {career.deadline && (
                    <span>
                      <Icon name="clock" size={14} />
                      {expired ? 'Closed' : relativeDeadline(career.deadline)}
                    </span>
                  )}
                </div>

                {career.skills.length > 0 && (
                  <div className="career-card__skills">
                    {career.skills.slice(0, 5).map((skill) => (
                      <span className="chip" key={skill}>
                        {skill}
                      </span>
                    ))}
                  </div>
                )}

                <div className="career-card__foot">
                  <span className="career-card__deadline">
                    {career.deadline ? `Apply by ${formatDate(career.deadline)}` : 'Deadline not specified'}
                  </span>
                  <Link className="btn btn--link" to={`/careers/${career.id}`}>
                    View details
                    <Icon name="arrowRight" size={14} />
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
