import { Link } from 'react-router-dom'
import { FOOTER_LINKS } from '../config/site.js'
import { useContent } from '../store/ContentContext.jsx'

export default function SiteFooter() {
  const { site, isDefaultLogo } = useContent()

  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <div className="site-footer__brand">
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

        <nav className="site-footer__links" aria-label="Footer">
          {FOOTER_LINKS.map((link) => (
            <Link className="site-footer__link" key={link.label} to={link.to}>
              {link.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="container site-footer__base">
        <span>
          &copy; {new Date().getFullYear()} {site.universityName}. Laboratory records are for
          academic use.
        </span>
        <span className="mono">
          {site.subjectCodeLabel}: {site.subjectCode}
        </span>
      </div>
    </footer>
  )
}