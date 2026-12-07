import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'

import { PRIMARY_NAV } from '../config/site.js'
import { useContent } from '../store/ContentContext.jsx'
import Icon from './Icon.jsx'
import ThemeToggle from './ThemeToggle.jsx'
import { useBodyScrollLock, useFocusTrap } from '../hooks/useFocusTrap.js'

/**
 * Site header.
 *
 * The public navigation is exactly five destinations. Subjects is the only
 * destination with a dropdown; it opens by click or keyboard, closes on Escape,
 * on a click outside, and on navigation.
 *
 * The drawer is a sibling of the sticky header because `backdrop-filter` on the
 * header would otherwise make it the containing block for a fixed child. It
 * reuses the same navigation data, so desktop and mobile can never drift apart.
 */
export default function SiteHeader() {
  const { pathname, hash } = useLocation()
  const { site, isDefaultLogo } = useContent()

  const markClass = isDefaultLogo ? 'brand__mark' : 'brand__mark brand__mark--full'
  const [menuOpen, setMenuOpen] = useState(false)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const headerRef = useRef(null)
  const drawerRef = useRef(null)
  const dropdownRef = useRef(null)
  const dropdownButtonRef = useRef(null)

  const closeMenu = useCallback(() => setMenuOpen(false), [])
  const closeDropdown = useCallback(() => setDropdownOpen(false), [])

  useBodyScrollLock(menuOpen)
  useFocusTrap(menuOpen, drawerRef, closeMenu)

  /* A route change closes both navigation surfaces. */
  useEffect(() => {
    setMenuOpen(false)
    setDropdownOpen(false)
  }, [pathname, hash])

  /* Click outside the dropdown closes it, as does Escape. */
  useEffect(() => {
    if (!dropdownOpen) return undefined
    const onPointerDown = (event) => {
      if (
        !dropdownRef.current?.contains(event.target) &&
        !dropdownButtonRef.current?.contains(event.target)
      ) {
        setDropdownOpen(false)
      }
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setDropdownOpen(false)
        dropdownButtonRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [dropdownOpen])

  const isActive = (to) =>
    to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`)

  const subjectActive = pathname.startsWith('/subjects')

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
            <button
              type="button"
              className="btn btn--ghost btn--icon site-nav__toggle"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            >
              <Icon name={menuOpen ? 'close' : 'menu'} size={19} strokeWidth={2} />
            </button>

            <nav className="site-nav" aria-label="Primary">
              {PRIMARY_NAV.map((item) =>
                item.children ? (
                  <div className="site-nav__group" key={item.label}>
                    <button
                      ref={dropdownButtonRef}
                      type="button"
                      className={`site-nav__link site-nav__link--button${
                        subjectActive ? ' is-active' : ''
                      }`}
                      aria-expanded={dropdownOpen}
                      aria-controls="subjects-menu"
                      aria-haspopup="true"
                      onClick={() => setDropdownOpen((open) => !open)}
                      onKeyDown={(event) => {
                        if (event.key === 'ArrowDown') {
                          event.preventDefault()
                          setDropdownOpen(true)
                          window.requestAnimationFrame(() => {
                            dropdownRef.current?.querySelector('a')?.focus()
                          })
                        }
                      }}
                    >
                      {item.label}
                      <Icon
                        name="chevronDown"
                        size={13}
                        strokeWidth={2}
                        className={dropdownOpen ? 'site-nav__chevron is-open' : 'site-nav__chevron'}
                      />
                    </button>

                    <div
                      ref={dropdownRef}
                      id="subjects-menu"
                      className={`site-nav__dropdown${dropdownOpen ? ' is-open' : ''}`}
                      hidden={!dropdownOpen}
                    >
                      {item.children.map((child) => (
                        <NavLink
                          key={child.to}
                          to={child.to}
                          end={child.to === '/subjects'}
                          className={({ isActive: active }) =>
                            `site-nav__dropdown-link${active ? ' is-active' : ''}`
                          }
                          onClick={closeDropdown}
                        >
                          {child.label}
                        </NavLink>
                      ))}
                    </div>
                  </div>
                ) : (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive: active }) =>
                      `site-nav__link${active || isActive(item.to) ? ' is-active' : ''}`
                    }
                    aria-current={isActive(item.to) ? 'page' : undefined}
                  >
                    {item.label}
                  </NavLink>
                ),
              )}
            </nav>

            <ThemeToggle />
          </div>
        </div>
      </header>

      <div
        className={`site-drawer${menuOpen ? ' site-drawer--open' : ''}`}
        aria-hidden={!menuOpen}
      >
        <button
          type="button"
          className="site-drawer__scrim"
          aria-label="Close navigation menu"
          tabIndex={menuOpen ? 0 : -1}
          onClick={closeMenu}
        />
        <div
          id="mobile-nav"
          ref={drawerRef}
          className="site-drawer__panel"
          role="dialog"
          aria-modal="true"
          aria-label="Site navigation"
        >
          <div className="site-drawer__head">
            <span className="site-drawer__title">Navigate</span>
            <button
              type="button"
              className="btn btn--ghost btn--icon"
              onClick={closeMenu}
              aria-label="Close navigation menu"
            >
              <Icon name="close" size={18} />
            </button>
          </div>

          <nav className="site-drawer__list" aria-label="Mobile navigation">
            {PRIMARY_NAV.map((item) => (
              <div className="site-drawer__group" key={item.label}>
                <Link
                  to={item.to}
                  className={`site-drawer__link${isActive(item.to) ? ' is-active' : ''}`}
                  onClick={closeMenu}
                >
                  {item.label}
                  <Icon name="chevronRight" size={16} />
                </Link>
                {item.children?.slice(1).map((child) => (
                  <Link
                    key={child.to}
                    to={child.to}
                    className="site-drawer__sub-link"
                    onClick={closeMenu}
                  >
                    {child.label}
                  </Link>
                ))}
              </div>
            ))}
          </nav>

          <div className="site-drawer__foot">
            <span className="mono">
              {site.subjectCodeLabel}: {site.subjectCode}
            </span>
            <ThemeToggle />
          </div>
        </div>
      </div>
    </>
  )
}
