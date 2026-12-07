import { Link, Navigate, useParams } from 'react-router-dom'

import Icon from '../components/Icon.jsx'
import { useContent } from '../store/ContentContext.jsx'
import { isCareerExpired } from '../store/platformStore.js'
import { formatDate, relativeDeadline } from '../lib/platform.js'

/** One internship or job, with its official application link. */
export default function CareerDetailPage() {
  const { careerId } = useParams()
  const { careers, canEdit } = useContent()
  const career = careers.find((entry) => entry.id === careerId)

  if (!career || !career.published) {
    return <Navigate to="/careers" replace />
  }

  const expired = isCareerExpired(career)
  const applyLink = career.applyUrl

  return (
    <>
      <div className="career-hero">
        <div className="career-hero__copy">
          <span className="badge badge--navy">
            <Icon name="briefcase" size={12} />
            {career.type} &middot; {career.workMode}
          </span>
          <h1 className="career-hero__title">{career.title}</h1>
          <p className="career-hero__company">{career.company}</p>
          <div className="career-hero__meta">
            <span>
              <Icon name="mapPin" size={15} />
              {career.location}
            </span>
            {career.deadline && (
              <span>
                <Icon name="clock" size={15} />
                {formatDate(career.deadline)}
              </span>
            )}
            {expired && <span className="badge badge--red">Expired</span>}
            {!career.published && <span className="badge badge--gold">Draft</span>}
          </div>
        </div>
        <div className="career-hero__actions">
          {applyLink && !expired ? (
            <a
              className="btn btn--primary"
              href={applyLink}
              target="_blank"
              rel="noopener noreferrer"
            >
              Apply on the official site
              <Icon name="externalLink" size={15} />
            </a>
          ) : (
            <span className="btn btn--primary" aria-disabled="true">
              {expired ? 'Applications closed' : 'No application link published'}
            </span>
          )}
          {applyLink && expired && (
            <a
              className="btn btn--ghost"
              href={applyLink}
              target="_blank"
              rel="noopener noreferrer"
            >
              View original listing
              <Icon name="externalLink" size={14} />
            </a>
          )}
          <Link className="btn btn--ghost" to="/careers">
            <Icon name="arrowLeft" size={15} />
            All careers
          </Link>
          {canEdit && (
            <Link className="btn btn--ghost" to="/developer?tab=careers">
              <Icon name="fileText" size={15} />
              Manage
            </Link>
          )}
        </div>
      </div>

      {expired && (
        <p className="notice notice--warn" role="status">
          <Icon name="alert" size={16} />
          This opportunity closed on {formatDate(career.deadline)}. The page is kept for
          reference, and the application action is disabled.
        </p>
      )}
      {!expired && career.deadline && (
        <p className="notice notice--info" role="status">
          <Icon name="clock" size={16} />
          {relativeDeadline(career.deadline)}. Apply on the official page before the deadline.
        </p>
      )}

      <div className="career-layout">
        <div className="career-main">
          <section className="detail-block">
            <h2 className="detail-block__title">About the role</h2>
            <p className="rich__p">{career.description || 'The full description has not been published.'}</p>
          </section>

          {career.companyAbout && (
            <section className="detail-block">
              <h2 className="detail-block__title">About {career.company}</h2>
              <p className="rich__p">{career.companyAbout}</p>
              {career.companyUrl && (
                <div className="detail-links" style={{ marginTop: 'var(--sp-3)' }}>
                  <a
                    className="btn btn--ghost"
                    href={career.companyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Company website
                    <Icon name="externalLink" size={14} />
                  </a>
                </div>
              )}
            </section>
          )}

          <section className="detail-block">
            <h2 className="detail-block__title">Eligibility</h2>
            <p className="rich__p">{career.eligibility || 'Eligibility is confirmed by the employer.'}</p>
          </section>

          {career.skills.length > 0 && (
            <section className="detail-block">
              <h2 className="detail-block__title">Skills</h2>
              <div className="chip-row">
                {career.skills.map((skill) => (
                  <span className="chip" key={skill}>
                    {skill}
                  </span>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="career-side">
          <h2 className="career-side__title">At a glance</h2>
          <dl className="career-facts">
            <div>
              <dt>Company</dt>
              <dd>
                {career.companyUrl ? (
                  <a href={career.companyUrl} target="_blank" rel="noopener noreferrer">
                    {career.company}
                  </a>
                ) : (
                  career.company
                )}
              </dd>
            </div>
            <div>
              <dt>Type</dt>
              <dd>{career.type}</dd>
            </div>
            <div>
              <dt>Location</dt>
              <dd>{career.location}</dd>
            </div>
            <div>
              <dt>Work mode</dt>
              <dd>{career.workMode}</dd>
            </div>
            <div>
              <dt>Deadline</dt>
              <dd>{formatDate(career.deadline, 'Not specified')}</dd>
            </div>
            <div>
              <dt>Posted</dt>
              <dd>{formatDate(career.postedAt, 'Not specified')}</dd>
            </div>
          </dl>
          <p className="career-side__note">
            <Icon name="info" size={14} />
            Apply only through the official employer link. The university does not request
            payment for an application.
          </p>
        </aside>
      </div>
    </>
  )
}
