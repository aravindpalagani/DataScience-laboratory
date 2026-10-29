import Icon from '../components/Icon.jsx'

/**
 * Projects page.
 *
 * Only one project is currently featured: SkyCast, the standalone weather
 * dashboard in the student's project folder. Its description and features below
 * come from that project's own page and interface - the weather highlights,
 * hourly and seven-day forecasts, location search, geolocation, theme and
 * typography controls. The repository URL is the public GitHub repository for
 * that folder.
 */
const SKYCAST = {
  name: 'SkyCast',
  description:
    'A responsive weather dashboard for cities and villages. It shows current conditions, the next 24 hours and a seven-day forecast, with humidity, wind, pressure, UV index, visibility and air-quality highlights.',
  technologies: ['HTML5', 'CSS3', 'JavaScript', 'WeatherAPI', 'Open-Meteo', 'Lucide'],
  features: [
    'Current conditions with humidity, wind, pressure, UV index, visibility and air quality',
    'Next 24 hours and a seven-day forecast',
    'City and village search with location suggestions',
    'Geolocation, light/dark theme and typography controls',
  ],
  repository: 'aravindpalagani/skycast',
  githubUrl: 'https://github.com/aravindpalagani/skycast',
}

export default function ProjectsPage() {
  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <span className="badge badge--navy">
            <Icon name="book" size={12} />
            Projects
          </span>
          <h1 className="page-head__title">Student Projects</h1>
          <p className="page-head__lead">
            A featured student project, built as a responsive weather dashboard.
            Explore the application and its source code on GitHub.
          </p>
        </div>
      </div>

      <div className="module-grid module-grid--single">
        <article className="card card--pad project-card" aria-labelledby="skycast-title">
          <div className="project-card__layout">
            <div className="project-card__main">
              <div className="card__head">
                <span className="badge badge--navy">
                  <Icon name="cloudSun" size={13} />
                  Weather application
                </span>
                <span className="badge badge--red">Featured project</span>
              </div>

              <h2 id="skycast-title" className="card__title project-card__title">
                {SKYCAST.name}
              </h2>
              <p className="rich__p">{SKYCAST.description}</p>

              <div className="project-card__tech" aria-label="Technologies used">
                {SKYCAST.technologies.map((technology) => (
                  <span className="chip" key={technology}>
                    {technology}
                  </span>
                ))}
              </div>
            </div>

            <aside className="project-card__side" aria-label="SkyCast features">
              <p className="project-card__side-label">At a glance</p>
              <ul className="rich__list">
                {SKYCAST.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
            </aside>
          </div>

          <div className="project-card__footer">
            <span className="project-card__repo">
              <Icon name="github" size={15} />
              <span className="mono">{SKYCAST.repository}</span>
            </span>

            <a
              className="btn btn--primary project-card__github"
              href={SKYCAST.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="View on GitHub (opens in a new tab)"
            >
              <Icon name="github" size={16} />
              View on GitHub
              <Icon name="externalLink" size={14} />
            </a>
          </div>
        </article>
      </div>
    </>
  )
}
