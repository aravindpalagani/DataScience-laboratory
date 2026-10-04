import { useCallback, useEffect, useState } from 'react'

import {
  applyTheme,
  readStoredTheme,
  resolveTheme,
  selectTheme,
  watchSystemTheme,
} from '../lib/theme.js'

/**
 * Theme toggle: one button that switches between Light and Dark.
 *
 * It replaces the earlier three-option Light / Dark / System Default control.
 * The System option is gone from the interface but NOT from the product: a
 * visitor who has never chosen a theme still follows the browser and Windows
 * setting, because readStoredTheme() defaults to 'system' and the pre-paint
 * script in index.html resolves it through prefers-color-scheme.
 *
 * What changed is only what the button writes. Choosing explicitly pins Light or
 * Dark, so the button is honest about being an override; the very first click
 * from an untouched visitor simply resolves whatever the system asked for and
 * then pins the opposite for next time.
 *
 * The visual result is unchanged: both themes are the same token overrides that
 * already ship, so nothing about either design moves.
 */
export default function ThemeToggle() {
  /* The stored choice, plus what is actually painted right now. */
  const [theme, setTheme] = useState(() => readStoredTheme())
  const [resolved, setResolved] = useState(() => resolveTheme(readStoredTheme()))

  /*
   * While the visitor has not pinned a choice, keep following the OS live.
   * Once they pick, the subscription stops mattering because their choice wins.
   */
  useEffect(() => {
    const repaint = () => {
      const current = readStoredTheme()
      setTheme(current)
      const next = resolveTheme(current)
      setResolved(next)
      applyTheme(current)
    }
    return watchSystemTheme(theme, repaint)
  }, [theme])

  const isDark = resolved === 'dark'
  const followingSystem = theme === 'system'

  const toggle = useCallback(() => {
    const next = isDark ? 'light' : 'dark'
    const stored = selectTheme(next)
    setTheme(stored)
    setResolved(resolveTheme(stored))
  }, [isDark])

  const label = isDark ? 'Switch to the light theme' : 'Switch to the dark theme'

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={toggle}
      title={
        followingSystem
          ? `${label} (currently following your system)`
          : label
      }
      aria-label={label}
      /*
       * aria-pressed describes the state the button toggles TO is ambiguous for a
       * two-state switch, so the accessible name carries the action and the
       * pressed state reports what is currently shown.
       */
      aria-pressed={isDark}
      data-theme-state={resolved}
    >
      <span className="theme-toggle__icon" aria-hidden="true">
        {isDark ? '🌙' : '☀️'}
      </span>
    </button>
  )
}