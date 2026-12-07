import { Link } from 'react-router-dom'
import { useContent } from '../store/ContentContext.jsx'

/**
 * Institutional footer.
 *
 * Groups the platform by what a visitor is trying to do: choose a subject,
 * reach a portal, or find the university.
 */
export default function SiteFooter() {
  const { site } = useContent()

  return (
    <footer className="site-footer">
      <div className="container site-footer__top">
        <div className="site-footer__brand-block">
          <span className="site-footer__logo">
            <img
              src={site.logo.src}
              alt={`${site.universityName} logo`}
              width="104"
              height="53"
              loading="lazy"
              decoding="async"
            />
          </span>
          <div>
            <p className="site-footer__name">{site.universityName}</p>
            <p className="site-footer__line">
              {site.labNameDisplay} &middot; {site.location}
            </p>
          </div>
        </div>

        <nav className="site-footer__col" aria-label="Subjects">
          <p className="site-footer__heading">Subjects</p>
          <Link className="site-footer__link" to="/subjects/data-science">
            Data Science
          </Link>
          <Link className="site-footer__link" to="/subjects/cloud-computing">
            Cloud Computing
          </Link>
          <Link className="site-footer__link" to="/subjects">
            All subject portals
          </Link>
        </nav>

        <nav className="site-footer__col" aria-label="Platform">
          <p className="site-footer__heading">Platform</p>
          <Link className="site-footer__link" to="/hackathon">
            Hackathon
          </Link>
          <Link className="site-footer__link" to="/projects">
            Projects
          </Link>
          <Link className="site-footer__link" to="/skill-learn">
            Skill Learn
          </Link>
          <Link className="site-footer__link" to="/careers">
            Careers
          </Link>
        </nav>

        <div className="site-footer__col">
          <p className="site-footer__heading">University</p>
          <p className="site-footer__text">{site.location}</p>
          <p className="site-footer__text">{site.labNameDisplay}</p>
          <Link className="site-footer__link" to="/developer">
            Developer Mode
          </Link>
        </div>
      </div>

      <div className="container site-footer__base">
        <span>
          &copy; {new Date().getFullYear()} {site.universityName}. Academic content is published
          for teaching and laboratory use.
        </span>
      </div>
    </footer>
  )
}
