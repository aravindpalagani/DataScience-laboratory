import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { NAV_LINKS } from '../config/site.js'
import { useContent } from '../store/ContentContext.jsx'
import Icon from './Icon.jsx'
import ThemeToggle from './ThemeToggle.jsx'

/**
 * Sticky top bar: the institutional mark on the left, primary navigation and
 * the subject code on the right.
 *
 * Desktop: full navigation with Tools, Projects, Resources and Lab.
 * Mobile (below 1024px): navigation collapses behind a hamburger menu that
 * opens a drawer listing every nav target. The notification bell sits beside
 * the theme toggle and opens a panel of recent local activity.
 */
export default function SiteHeader() {
  const { hash } = useLocation()
  const { site, isDefaultLogo } = useContent()

  const markClass = isDefaultLogo ? 'brand__mark' : 'brand__mark brand__mark--full'
  const [menuOpen, setMenuOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const headerRef = useRef(null)
  const drawerRef = useRef(null)

  /* Close the mobile menu when a link is clicked. */
  const closeMenu = useCallback(() => setMenuOpen(false), [])

  /* Close the notification panel when a link is clicked. */
  const closeNotifications = useCallback(() => setNotificationsOpen(false), [])

  /*
   * Click outside to close the drawer. The drawer lives outside the header in
   * the DOM (see the note on the drawer below), so both surfaces are checked.
   */
  useEffect(() => {
    const onClick = (event) => {
      const inHeader = headerRef.current?.contains(event.target)
      const inDrawer = drawerRef.current?.contains(event.target)
      if (!inHeader && !inDrawer) setMenuOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  /* Escape closes the drawer, preserving the usual dialog expectation. */
  useEffect(() => {
    if (!menuOpen) return
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [menuOpen])

  return (
    <>
      <header className="site-header" ref={headerRef}>
        <div className="container site-header__inner">
        <Link className="brand" to="/" aria-label={`${site.universityName} home`}>
          <span className={markClass}>
            <img src={site.logo.src} alt="" width="48" height="48" />
          </span>
          <span className="brand__text">
            <span className="brand__title">{site.universityName}</span>
            <span className="brand__sub">{site.labName}</span>
          </span>
        </Link>

        <div className="site-header__right">
          {/* Mobile hamburger menu */}
          <button
            type="button"
            className="btn btn--ghost btn--icon nav__mobile-toggle"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            <Icon name={menuOpen ? 'close' : 'menu'} size={18} strokeWidth={2} />
          </button>

          {/* Desktop navigation (visible at 1024px+) */}
          <nav className="nav" aria-label="Primary">
            {NAV_LINKS.map((link) => {
              if (link.to.includes('#')) {
                const isActive = hash === `#${link.to.split('#')[1]}`
                return (
                  <Link
                    key={link.label}
                    to={link.to}
                    className={isActive ? 'nav__link is-active' : 'nav__link'}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={closeMenu}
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
                  onClick={closeMenu}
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

          {/* Notification bell */}
          <button
            type="button"
            className="btn btn--ghost btn--icon nav__notification"
            onClick={() => setNotificationsOpen((open) => !open)}
            aria-expanded={notificationsOpen}
            aria-controls="notification-panel"
            aria-label={notificationsOpen ? 'Close notifications' : 'Open notifications'}
          >
            <Icon name="bell" size={18} strokeWidth={2} />
            {notificationsOpen && (
              <span className="nav__notification__close" aria-hidden="true">
                <Icon name="close" size={12} strokeWidth={2} />
              </span>
            )}
          </button>

          {/* Notification panel */}
          {notificationsOpen && (
            <div className="nav__notification-panel" role="menu" aria-label="Notifications">
              <div className="nav__notification-panel__head">
                <span className="nav__notification-panel__title">Recent activity</span>
                <button
                  type="button"
                  className="btn btn--ghost btn--icon"
                  onClick={closeNotifications}
                  aria-label="Close notifications"
                >
                  <Icon name="close" size={16} strokeWidth={2} />
                </button>
              </div>
              <div className="nav__notification-panel__list">
                <div className="nav__notification-item">
                  <Icon name="flask" size={14} strokeWidth={1.6} />
                  <div className="nav__notification-item__text">
                    <div className="nav__notification-item__title">
                      Experiments updated
                    </div>
                    <div className="nav__notification-item__time">
                      Experiments 7-10 added to the catalogue
                    </div>
                  </div>
                </div>
                <div className="nav__notification-item">
                  <Icon name="chart" size={14} strokeWidth={1.6} />
                  <div className="nav__notification-item__text">
                    <div className="nav__notification-item__title">
                      Carousel enabled
                    </div>
                    <div className="nav__notification-item__time">
                      Browse experiments horizontally
                    </div>
                  </div>
                </div>
                <div className="nav__notification-item">
                  <Icon name="bell" size={14} strokeWidth={1.6} />
                  <div className="nav__notification-item__text">
                    <div className="nav__notification-item__title">
                      No new notifications
                    </div>
                    <div className="nav__notification-item__time">
                      All clear
                    </div>
                  </div>
                </div>
              </div>
              <div className="nav__notification-panel__foot">
                <button
                  type="button"
                  className="btn btn--link"
                  onClick={closeNotifications}
                >
                  View all activity
                </button>
              </div>
            </div>
          )}

          <ThemeToggle />
        </div>
        </div>
      </header>

      {/*
        The drawer is deliberately a sibling of the sticky header, not a child.
        `.site-header` uses backdrop-filter, which makes it the containing block
        for fixed descendants. Inside it, the closed drawer was translated only
        its own width, stayed on screen as a vertical strip, and added ~800px of
        document overflow. As a viewport-fixed sibling it animates fully off the
        right edge and cannot affect the page width.
      */}
      <div
        id="mobile-nav"
        ref={drawerRef}
        className={`nav__mobile-drawer ${menuOpen ? 'nav__mobile-drawer--open' : ''}`}
        role="navigation"
        aria-label="Mobile navigation"
        aria-hidden={!menuOpen}
      >
        <nav className="nav__mobile-list">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.label}
              to={link.to}
              className="nav__mobile-item"
              onClick={closeMenu}
            >
              {link.label === 'Home' && <Icon name="home" size={18} strokeWidth={2} />}
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </>
  )
}
