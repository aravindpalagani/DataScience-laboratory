import { useCallback, useDeferredValue, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import ExperimentCarousel from '../components/ExperimentCarousel.jsx'
import HeroSection from '../components/HeroSection.jsx'
import Icon from '../components/Icon.jsx'
import SearchBar from '../components/SearchBar.jsx'
import UniversityHeaderCard from '../components/UniversityHeaderCard.jsx'
import { useAddedExperiments } from '../hooks/useAddedExperiments.js'
import { searchExperiments as filterExperiments } from '../data/experiments.js'
import { useContent, useExperiments } from '../store/ContentContext.jsx'
import { formatDateRange, relativeDeadline } from '../lib/platform.js'
import { LEARNING_LEVELS, PROJECT_STAGES } from '../store/platformStore.js'

/**
 * University platform home.
 *
 * The page is built from real published records. Sections with no records are
 * omitted rather than filled with sample content. The Data Science experiment
 * catalogue remains on the page because it is the original, fully populated
 * laboratory; Developer Mode is open and needs no PIN or account.
 */
export default function HomePage() {
  const EXPERIMENTS = useExperiments()
  const shortlist = useAddedExperiments()
  const {
    publishedSubjects,
    publishedProjects,
    publishedHackathons,
    publishedLearningPaths,
    publishedCareers,
    canEdit,
    requestExperimentsManager,
    getSubjectById,
  } = useContent()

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

      <div className="home-section">
        <UniversityHeaderCard />
      </div>

      <section className="platform-intro" aria-labelledby="platform-intro-title">
        <div className="platform-intro__lead">
          <span className="eyebrow">A connected academic platform</span>
          <h2 className="platform-intro__title" id="platform-intro-title">
            Built around what students actually do next.
          </h2>
        </div>
        <div className="platform-intro__points">
          <div>
            <span className="platform-intro__icon">
              <Icon name="layers" size={20} />
            </span>
            <h3>Subject portals</h3>
            <p>Each subject owns its experiments, modules, tools and resources.</p>
          </div>
          <div>
            <span className="platform-intro__icon">
              <Icon name="sparkles" size={20} />
            </span>
            <h3>Build and compete</h3>
            <p>Hackathons and project work turn coursework into something public.</p>
          </div>
          <div>
            <span className="platform-intro__icon">
              <Icon name="briefcase" size={20} />
            </span>
            <h3>Move toward work</h3>
            <p>Structured learning paths lead to verified internships and jobs.</p>
          </div>
        </div>
      </section>

      <section className="home-section" id="subjects" aria-labelledby="home-subjects-title">
        <div className="section-heading">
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
        </div>

        <div className="home-subject-grid">
          {publishedSubjects.map((subject) => {
            const projectCount = publishedProjects.filter(
              (project) => project.subjectId === subject.id,
            ).length
            return (
              <article className={`home-subject home-subject--${subject.accent}`} key={subject.id}>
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
                  <span>{subject.id === 'data-science' ? EXPERIMENTS.length : subject.content?.experiments?.length ?? 0} experiments</span>
                  <span>{projectCount} projects</span>
                </div>
                <Link className="home-subject__cta" to={`/subjects/${subject.id}`}>
                  Enter {subject.name}
                  <Icon name="arrowRight" size={15} />
                </Link>
              </article>
            )
          })}
        </div>
      </section>

      {featuredProjects.length > 0 && (
        <section className="home-section" aria-labelledby="home-projects-title">
          <div className="section-heading">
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
          </div>

          <div className="platform-grid platform-grid--three">
            {featuredProjects.map((project) => (
              <Link
                className="platform-card card card--hover card--pad home-project-card"
                key={project.id}
                to={`/projects/${project.id}`}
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
          </div>
        </section>
      )}

      {liveEvents.length > 0 && (
        <section className="home-section" aria-labelledby="home-hackathons-title">
          <div className="section-heading">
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
          </div>

          <div className="home-event-list">
            {liveEvents.map((event) => (
              <Link className="home-event" key={event.id} to={`/hackathon/${event.id}`}>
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
          </div>
        </section>
      )}

      {featuredPaths.length > 0 && (
        <section className="home-section" aria-labelledby="home-skills-title">
          <div className="section-heading">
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
          </div>

          <div className="home-skill-grid">
            {featuredPaths.map((path) => (
              <Link className="home-skill" key={path.id} to={`/skill-learn/${path.id}`}>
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
          </div>
        </section>
      )}

      {activeCareers.length > 0 && (
        <section className="home-section" aria-labelledby="home-careers-title">
          <div className="section-heading">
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
          </div>

          <div className="home-career-list">
            {activeCareers.map((career) => (
              <Link className="home-career" key={career.id} to={`/careers/${career.id}`}>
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
          </div>
        </section>
      )}

      <section className="home-section" id="experiments" aria-labelledby="experiments-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Data Science Laboratory</span>
            <h2 className="section-heading__title" id="experiments-title">
              Experiment catalogue
            </h2>
          </div>
          <div className="section-heading__actions">
            {canEdit && (
              <button type="button" className="btn btn--primary btn--add" onClick={requestExperimentsManager}>
                <span className="btn__plus" aria-hidden="true">
                  <Icon name="plus" size={15} strokeWidth={2.4} />
                </span>
                Manage
              </button>
            )}
            <Link className="btn btn--ghost" to="/subjects/data-science/experiments">
              Subject view
              <Icon name="arrowRight" size={15} />
            </Link>
          </div>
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

      <section className="home-section" aria-labelledby="home-quick-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Quick navigation</span>
            <h2 className="section-heading__title" id="home-quick-title">
              Go straight to the work
            </h2>
          </div>
        </div>
        <div className="quick-nav">
          {[
            { to: '/modules', icon: 'layers', title: 'Modules', text: 'Lecture notes, slides and worksheets.' },
            { to: '/tools', icon: 'terminal', title: 'Tools', text: 'The libraries and environments used in the lab.' },
            { to: '/resources', icon: 'database', title: 'Resources', text: 'Datasets, notebooks and reference documentation.' },
            { to: '/lab', icon: 'code', title: 'Lab', text: 'Setup, execution and working practices.' },
          ].map((item) => (
            <Link className="quick-nav__card" key={item.to} to={item.to}>
              <span className="quick-nav__icon">
                <Icon name={item.icon} size={20} />
              </span>
              <span>
                <span className="quick-nav__title">{item.title}</span>
                <span className="quick-nav__text">{item.text}</span>
              </span>
              <Icon name="arrowUpRight" size={16} className="quick-nav__go" />
            </Link>
          ))}
        </div>
      </section>
    </>
  )
}
