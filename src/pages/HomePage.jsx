import { useCallback, useDeferredValue, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import ExperimentCarousel from '../components/ExperimentCarousel.jsx'
import HeroSection from '../components/HeroSection.jsx'
import Icon from '../components/Icon.jsx'
import Reveal from '../components/Reveal.jsx'
import SearchBar from '../components/SearchBar.jsx'
import Stagger from '../components/Stagger.jsx'
import { useAddedExperiments } from '../hooks/useAddedExperiments.js'
import { searchExperiments as filterExperiments } from '../data/experiments.js'
import { useContent } from '../store/ContentContext.jsx'
import { formatDateRange, relativeDeadline } from '../lib/platform.js'
import { LEARNING_LEVELS, PROJECT_STAGES } from '../store/platformStore.js'

/**
 * University platform home.
 *
 * The page is built from real published records. Sections with no records are
 * omitted rather than filled with sample content. The experiment catalogue of
 * the core subject stays on the page because it is the original, fully populated
 * laboratory; the subject comes from the `core` flag rather than a fixed id.
 */
export default function HomePage() {
  const shortlist = useAddedExperiments()
  const {
    publishedSubjects,
    publishedProjects,
    publishedHackathons,
    publishedLearningPaths,
    publishedCareers,
    canEdit,
    experimentsForSubject,
    getSubjectCounts,
    requestExperimentsManager,
    getSubjectById,
  } = useContent()

  /*
   * The home page still opens on the original laboratory catalogue. Which
   * subject that is comes from the `core` flag on the subject record, not from
   * a hardcoded id, so the legacy entry points can follow the data if the
   * institution ever changes its core subject.
   */
  const coreSubject = publishedSubjects.find((subject) => subject.core) || publishedSubjects[0] || null
  const EXPERIMENTS = useMemo(
    () => (coreSubject ? experimentsForSubject(coreSubject.id) : []),
    [coreSubject, experimentsForSubject],
  )

  const [query, setQuery] = useState('')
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

  const liveEvents = useMemo(
    () =>
      publishedHackathons
        .filter((event) => event.phase === 'upcoming' || event.phase === 'ongoing')
        .sort((a, b) => (a.startDate || '9999').localeCompare(b.startDate || '9999'))
        .slice(0, 3),
    [publishedHackathons],
  )

  const featuredProjects = useMemo(
    () =>
      [...publishedProjects]
        .sort((a, b) => Number(b.featured) - Number(a.featured) || a.title.localeCompare(b.title))
        .slice(0, 3),
    [publishedProjects],
  )

  const featuredPaths = useMemo(
    () =>
      [...publishedLearningPaths]
        .sort((a, b) => Number(b.featured) - Number(a.featured) || a.title.localeCompare(b.title))
        .slice(0, 3),
    [publishedLearningPaths],
  )

  const activeCareers = useMemo(() => {
    const today = new Date()
    return publishedCareers
      .filter((career) => {
        if (!career.deadline) return true
        const end = new Date(`${career.deadline}T23:59:59`)
        return !Number.isFinite(end.getTime()) || end.getTime() >= today.getTime()
      })
      .slice(0, 3)
  }, [publishedCareers])

  const stageLabel = (stage) => PROJECT_STAGES.find((entry) => entry.value === stage)?.label || stage
  const levelLabel = (level) => LEARNING_LEVELS.find((entry) => entry.value === level)?.label || level

  return (
    <>
      <HeroSection
        subjectCount={publishedSubjects.length}
        experimentCount={EXPERIMENTS.length}
        projectCount={publishedProjects.length}
        hackathonCount={liveEvents.length}
      />

      <section className="home-section" id="subjects" aria-labelledby="home-subjects-title">
        <Reveal className="section-heading">
          <div>
            <span className="eyebrow">Subjects</span>
            <h2 className="section-heading__title" id="home-subjects-title">
              Choose your laboratory
            </h2>
          </div>
          <Link className="btn btn--ghost" to="/subjects">
            All subjects
            <Icon name="arrowRight" size={15} />
          </Link>
        </Reveal>

        <Stagger className="home-subject-grid">
          {publishedSubjects.map((subject) => {
            const counts = getSubjectCounts(subject.id)
            return (
              <article className={`home-subject home-subject--${subject.accent}`} key={subject.id} data-pointer-card>
                <div className="home-subject__head">
                  <span className="home-subject__mark">
                    <Icon name={subject.icon} size={24} />
                  </span>
                  <span className="home-subject__code">{subject.code || 'SUBJECT'}</span>
                </div>
                <h3 className="home-subject__title">
                  <Link to={`/subjects/${subject.id}`}>{subject.name}</Link>
                </h3>
                <p className="home-subject__text">{subject.tagline}</p>
                <div className="home-subject__meta">
                  <span>{counts.experiments} experiments</span>
                  <span>{counts.modules} modules</span>
                  <span>{counts.projects} projects</span>
                </div>
                <Link className="home-subject__cta" to={`/subjects/${subject.id}`}>
                  Enter {subject.name}
                  <Icon name="arrowRight" size={15} />
                </Link>
              </article>
            )
          })}
        </Stagger>
      </section>

      {featuredProjects.length > 0 && (
        <section className="home-section" aria-labelledby="home-projects-title">
          <Reveal className="section-heading">
            <div>
              <span className="eyebrow">Projects</span>
              <h2 className="section-heading__title" id="home-projects-title">
                Student work, published
              </h2>
            </div>
            <Link className="btn btn--ghost" to="/projects">
              View gallery
              <Icon name="arrowRight" size={15} />
            </Link>
          </Reveal>

          <Stagger className="platform-grid platform-grid--three">
            {featuredProjects.map((project) => (
              <Link
                className="platform-card card card--hover card--pad home-project-card"
                key={project.id}
                to={`/projects/${project.id}`}
                data-pointer-card
              >
                <div className="platform-card__head">
                  <span className="platform-card__icon">
                    <Icon name="grid" size={18} />
                  </span>
                  <span className={`badge${project.stage === 'completed' ? ' badge--success' : ' badge--navy'}`}>
                    {stageLabel(project.stage)}
                  </span>
                  {project.featured && <span className="badge badge--gold">Featured</span>}
                </div>
                <h3 className="platform-card__title">{project.title}</h3>
                <p className="platform-card__text">{project.summary}</p>
                <div className="platform-card__meta">
                  <span>{getSubjectById(project.subjectId)?.name || 'Student project'}</span>
                  {project.technologies?.slice(0, 2).map((technology) => (
                    <span className="chip" key={technology}>
                      {technology}
                    </span>
                  ))}
                </div>
              </Link>
            ))}
          </Stagger>
        </section>
      )}

      {liveEvents.length > 0 && (
        <section className="home-section" aria-labelledby="home-hackathons-title">
          <Reveal className="section-heading">
            <div>
              <span className="eyebrow">Hackathon</span>
              <h2 className="section-heading__title" id="home-hackathons-title">
                Open and upcoming events
              </h2>
            </div>
            <Link className="btn btn--ghost" to="/hackathon">
              All hackathons
              <Icon name="arrowRight" size={15} />
            </Link>
          </Reveal>

          <Stagger className="home-event-list">
            {liveEvents.map((event) => (
              <Link className="home-event" key={event.id} to={`/hackathon/${event.id}`} data-pointer-card>
                <span className={`hackathon-phase hackathon-phase--${event.phase}`}>
                  {event.phase === 'ongoing' ? 'Ongoing' : 'Upcoming'}
                </span>
                <div className="home-event__body">
                  <h3 className="home-event__title">{event.title}</h3>
                  <p className="home-event__meta">
                    {formatDateRange(event.startDate, event.endDate)} &middot; {event.mode}
                    {event.registrationDeadline
                      ? ` · registration ${relativeDeadline(event.registrationDeadline).toLowerCase()}`
                      : ''}
                  </p>
                </div>
                <Icon name="arrowRight" size={18} className="home-event__go" />
              </Link>
            ))}
          </Stagger>
        </section>
      )}

      {featuredPaths.length > 0 && (
        <section className="home-section" aria-labelledby="home-skills-title">
          <Reveal className="section-heading">
            <div>
              <span className="eyebrow">Skill Learn</span>
              <h2 className="section-heading__title" id="home-skills-title">
                Follow a path, not a pile of links
              </h2>
            </div>
            <Link className="btn btn--ghost" to="/skill-learn">
              All paths
              <Icon name="arrowRight" size={15} />
            </Link>
          </Reveal>

          <Stagger className="home-skill-grid">
            {featuredPaths.map((path) => (
              <Link className="home-skill" key={path.id} to={`/skill-learn/${path.id}`} data-pointer-card>
                <span className="home-skill__icon">
                  <Icon name={path.icon} size={20} />
                </span>
                <div>
                  <span className={`level-badge level-badge--${path.level}`}>{levelLabel(path.level)}</span>
                  <h3 className="home-skill__title">{path.title}</h3>
                  <p className="home-skill__meta">
                    {path.steps.length} steps
                    {path.duration ? ` · ${path.duration}` : ''}
                  </p>
                </div>
              </Link>
            ))}
          </Stagger>
        </section>
      )}

      {activeCareers.length > 0 && (
        <section className="home-section" aria-labelledby="home-careers-title">
          <Reveal className="section-heading">
            <div>
              <span className="eyebrow">Careers</span>
              <h2 className="section-heading__title" id="home-careers-title">
                Open opportunities
              </h2>
            </div>
            <Link className="btn btn--ghost" to="/careers">
              All careers
              <Icon name="arrowRight" size={15} />
            </Link>
          </Reveal>

          <Stagger className="home-career-list">
            {activeCareers.map((career) => (
              <Link className="home-career" key={career.id} to={`/careers/${career.id}`} data-pointer-card>
                <span className="home-career__type">{career.type}</span>
                <div className="home-career__body">
                  <h3 className="home-career__title">{career.title}</h3>
                  <p className="home-career__meta">
                    {career.company} &middot; {career.location} &middot; {career.workMode}
                  </p>
                </div>
                <span className="home-career__deadline">
                  {career.deadline ? relativeDeadline(career.deadline) : 'Open'}
                </span>
              </Link>
            ))}
          </Stagger>
        </section>
      )}

      <section className="home-section" id="experiments" aria-labelledby="experiments-title">
        <Reveal className="section-heading">
          <div>
            <span className="eyebrow">
              {coreSubject ? `${coreSubject.shortName || coreSubject.name} Laboratory` : 'Laboratory'}
            </span>
            <h2 className="section-heading__title" id="experiments-title">
              Experiment catalogue
            </h2>
          </div>
          <div className="section-heading__actions">
            {canEdit && coreSubject && (
              <button
                type="button"
                className="btn btn--primary btn--add"
                onClick={() => requestExperimentsManager(coreSubject.id)}
              >
                <span className="btn__plus" aria-hidden="true">
                  <Icon name="plus" size={15} strokeWidth={2.4} />
                </span>
                Manage
              </button>
            )}
            {coreSubject && (
              <Link className="btn btn--ghost" to={`/subjects/${coreSubject.id}/experiments`}>
                Subject view
                <Icon name="arrowRight" size={15} />
              </Link>
            )}
          </div>
        </Reveal>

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
