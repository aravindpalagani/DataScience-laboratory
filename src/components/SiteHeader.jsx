import { Link, NavLink, useLocation } from 'react-router-dom'
import { NAV_LINKS } from '../config/site.js'
import { useContent } from '../store/ContentContext.jsx'
import Icon from './Icon.jsx'
import ThemeToggle from './ThemeToggle.jsx'

/**
 * Sticky top bar: the institutional mark on the left, primary navigation and
 * the subject code on the right. Navigation collapses to the brand alone below
 * 720px because the two links remain reachable from the context bar and the
 * breadcrumb trail.
 */
export default function SiteHeader() {
  const { hash } = useLocation()
  const { site, isDefaultLogo } = useContent()

  const markClass = isDefaultLogo ? 'brand__mark' : 'brand__mark brand__mark--full'

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Link className="brand" to="/" aria-label={`${site.universityName} home`}>
          <span className={markClass}>
            <img src={site.logo.src} alt="" width="38" height="38" />
          </span>
          <span className="brand__text">
            <span className="brand__title">{site.universityName}</span>
            <span className="brand__sub">{site.labName}</span>
          </span>
        </Link>

        <div className="site-header__right">
          <nav className="nav" aria-label="Primary">
            {NAV_LINKS.map((link) => {
              /*
                A NavLink derives its active state from the pathname alone, so
                the "/#experiments" target would read as "current" on every
                page under "/". Hash links therefore check the fragment too,
                which keeps exactly one link marked aria-current at a time.
              */
              if (link.to.includes('#')) {
                const isActive = hash === `#${link.to.split('#')[1]}`
                return (
                  <Link
                    key={link.label}
                    to={link.to}
                    className={isActive ? 'nav__link is-active' : 'nav__link'}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {link.label}
                  </Link>
                )
              }

              return (
                <NavLink
                  key={link.label}
                  to={link.to}
                  end={link.end}
                  className={({ isActive }) => (isActive ? 'nav__link is-active' : 'nav__link')}
                >
                  {link.label === 'Home' && <Icon name="home" size={16} />}
                  {link.label}
                </NavLink>
              )
            })}
          </nav>

          <span className="subject-chip">
            <span className="subject-chip__label">{site.subjectCodeLabel}</span>
            <span className="subject-chip__value">{site.subjectCode}</span>
          </span>

          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}