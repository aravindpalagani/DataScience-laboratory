import { Link, Navigate, useParams } from 'react-router-dom'

import HackathonRegistrationForm from '../components/HackathonRegistrationForm.jsx'
import Icon from '../components/Icon.jsx'
import { useContent } from '../store/ContentContext.jsx'
import {
  HACKATHON_PHASES,
  isRegistrationClosed,
} from '../store/platformStore.js'
import { formatDate, formatDateRange, relativeDeadline } from '../lib/platform.js'

/**
 * One hackathon.
 *
 * The page states what is actually published. A missing problem statement list,
 * team list or winner list is an explicit "not published yet", not invented
 * sample data. Registration is only rendered when the event is open.
 */
export default function HackathonDetailPage() {
  const { hackathonId } = useParams()
  const { hackathons, canEdit } = useContent()
  const event = hackathons.find((entry) => entry.id === hackathonId)

  if (!event || !event.published) {
    return <Navigate to="/hackathon" replace />
  }

  const closed = isRegistrationClosed(event)
  const registrationReason = !event.registrationEnabled
    ? 'The organisers have closed registration.'
    : event.phase === 'completed'
      ? 'This event has finished.'
      : event.registrationDeadline
        ? 'The registration deadline has passed.'
        : 'Registration is not open.'

  const phaseLabel = HACKATHON_PHASES.find((entry) => entry.value === event.phase)?.label

  return (
    <>
      <section className={`hackathon-hero hackathon-hero--${event.phase}`}>
        {event.banner && (
          <img className="hackathon-hero__banner" src={event.banner} alt="" loading="lazy" decoding="async" />
        )}
        <div className="hackathon-hero__inner">
          <div className="hackathon-hero__copy">
            <span className={`hackathon-phase hackathon-phase--${event.phase}`}>{phaseLabel}</span>
            <h1 className="hackathon-hero__title">{event.title}</h1>
            {event.theme && <p className="hackathon-hero__theme">{event.theme}</p>}
            <p className="hackathon-hero__summary">{event.summary}</p>

            <div className="hackathon-hero__facts">
              <span>
                <Icon name="clock" size={15} />
                {formatDateRange(event.startDate, event.endDate)}
              </span>
              <span>
                <Icon name="mapPin" size={15} />
                {event.mode}
                {event.location ? ` · ${event.location}` : ''}
              </span>
              {event.prize && (
                <span>
                  <Icon name="sparkles" size={15} />
                  {event.prize}
                </span>
              )}
            </div>

            <div className="hackathon-hero__actions">
              {!closed && (
                <a className="btn btn--primary" href="#register">
                  Register a team
                  <Icon name="arrowRight" size={15} />
                </a>
              )}
              {event.submissionUrl && (
                <a
                  className="btn btn--ghost"
                  href={event.submissionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Icon name="externalLink" size={15} />
                  Submission portal
                </a>
              )}
              <Link className="btn btn--ghost" to="/hackathon">
                All hackathons
              </Link>
            </div>
          </div>

          <aside className="hackathon-hero__side">
            <p className="hackathon-hero__side-label">Key dates</p>
            <dl className="hackathon-dates">
              <div>
                <dt>Registration closes</dt>
                <dd>{formatDate(event.registrationDeadline, 'Not specified')}</dd>
                {event.registrationDeadline && (
                  <span className="hackathon-dates__note">
                    {relativeDeadline(event.registrationDeadline)}
                  </span>
                )}
              </div>
              <div>
                <dt>Submissions close</dt>
                <dd>{formatDate(event.submissionDeadline, 'Not specified')}</dd>
              </div>
              <div>
                <dt>Event dates</dt>
                <dd>{formatDateRange(event.startDate, event.endDate)}</dd>
              </div>
            </dl>
            {canEdit && (
              <Link className="btn btn--ghost" to="/developer?tab=hackathons">
                <Icon name="fileText" size={15} />
                Manage this event
              </Link>
            )}
          </aside>
        </div>
      </section>

      <div className="hackathon-layout">
        <div className="hackathon-main">
          <section className="detail-block">
            <h2 className="detail-block__title">About the event</h2>
            <p className="rich__p">{event.description || event.summary || 'Details will be announced by the organisers.'}</p>
          </section>

          {event.rules.length > 0 && (
            <section className="detail-block">
              <h2 className="detail-block__title">Rules and eligibility</h2>
              <ul className="rich__list">
                {event.rules.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
            </section>
          )}

          <section className="detail-block" id="problems">
            <div className="detail-block__head">
              <h2 className="detail-block__title">Problem statements</h2>
              <span className="chip">{event.problemStatements.length} published</span>
            </div>
            {event.problemStatements.length === 0 ? (
              <p className="detail-block__empty">
                No problem statements have been published yet. The organisers will add them
                before the event begins.
              </p>
            ) : (
              <div className="problem-list">
                {event.problemStatements.map((statement, index) => (
                  <article className="problem" key={statement.id}>
                    <span className="problem__number">{String(index + 1).padStart(2, '0')}</span>
                    <div>
                      <h3 className="problem__title">{statement.title}</h3>
                      {statement.description && <p className="rich__p">{statement.description}</p>}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="detail-block" id="teams">
            <div className="detail-block__head">
              <h2 className="detail-block__title">Registered teams</h2>
              <span className="chip">{event.teams.length} listed</span>
            </div>
            {event.teams.length === 0 ? (
              <p className="detail-block__empty">
                The public team list has not been published. Registration records are kept
                private and are visible only to the organisers.
              </p>
            ) : (
              <div className="team-grid">
                {event.teams.map((team) => (
                  <article className="team-card" key={team.id}>
                    <span className="team-card__icon">
                      <Icon name="user" size={18} />
                    </span>
                    <div>
                      <h3 className="team-card__name">{team.name}</h3>
                      {team.members && <p className="team-card__members">{team.members}</p>}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="detail-block" id="results">
            <div className="detail-block__head">
              <h2 className="detail-block__title">Winners and results</h2>
              {event.phase !== 'completed' && <span className="badge badge--navy">Not final</span>}
            </div>
            {event.winners.length === 0 ? (
              <p className="detail-block__empty">
                {event.phase === 'completed'
                  ? 'No results have been published for this event.'
                  : 'Results will be published after the event closes.'}
              </p>
            ) : (
              <div className="winner-list">
                {event.winners.map((winner) => (
                  <article className="winner" key={winner.id}>
                    <span className="winner__place">{winner.place}</span>
                    <div>
                      <h3 className="winner__team">{winner.team || 'Team to be confirmed'}</h3>
                      {winner.project && <p className="winner__project">{winner.project}</p>}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="hackathon-register" id="register">
          <div className="hackathon-register__head">
            <span className="eyebrow">Register</span>
            <h2 className="hackathon-register__title">Enter your team</h2>
            <p className="hackathon-register__text">
              {closed
                ? registrationReason
                : 'Submit one registration per team. The organisers will contact the team leader with next steps.'}
            </p>
          </div>

          {!event.published && (
            <p className="notice notice--warn" role="status">
              This event is still a draft. Publish it in Developer Mode before sharing the
              registration link.
            </p>
          )}

          <HackathonRegistrationForm
            hackathon={event}
            disabled={closed || !event.published}
            disabledReason={!event.published ? 'Publish this event first.' : registrationReason}
          />

          <p className="hackathon-register__privacy">
            <Icon name="info" size={14} />
            Registration details are stored securely for the organisers and are not shown in
            the public content document.
          </p>
        </aside>
      </div>
    </>
  )
}
