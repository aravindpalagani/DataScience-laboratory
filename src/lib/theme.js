/**
 * Theme selection: Light, Dark, or System Default.
 *
 * WHY A SEPARATE STORE
 * --------------------
 * The theme is a device preference, not site content. It is deliberately kept
 * out of the Supabase document so changing the appearance of one browser never
 * rewrites the shared content, and so it still works when Supabase is not
 * configured at all.
 *
 * WHY ATTRIBUTE + MEDIA QUERY
 * ---------------------------
 * Dark mode is expressed purely as an override of the existing design tokens in
 * :root. That means every colour, font, radius, shadow and animation in the
 * project keeps working untouched - dark mode does not restyle anything, it
 * only re-points the variables the whole site already reads.
 *
 * System Default is resolved with prefers-color-scheme, so it follows the
 * browser and Windows setting automatically, including while the page is open.
 */

export const THEME_KEY = 'mbu-dslab.theme.v1'

/*
 * The three values the store understands.
 *
 * System Default is NOT offered by the toggle any more - the interface is a
 * single Light/Dark switch. It stays here because it is what a visitor who has
 * never chosen is on, and because a value stored before the toggle existed must
 * still resolve rather than being discarded.
 */
export const THEMES = [
  { value: 'light', label: 'Light', icon: '☀️' },
  { value: 'dark', label: 'Dark', icon: '🌙' },
  { value: 'system', label: 'System Default', icon: '💻' },
]

const isThemeValue = (value) => THEMES.some((theme) => theme.value === value)

/** The stored choice, defaulting to following the system. */
export function readStoredTheme() {
  try {
    const stored = window.localStorage.getItem(THEME_KEY)
    return isThemeValue(stored) ? stored : 'system'
  } catch {
    return 'system'
  }
}

function storeTheme(theme) {
  try {
    window.localStorage.setItem(THEME_KEY, theme)
  } catch {
    /* a preference is a nicety, not a requirement */
  }
}

/** True when the browser or Windows is asking for a dark appearance. */
export function systemPrefersDark() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  )
}

/** The theme actually painted, once System Default has been resolved. */
export function resolveTheme(theme) {
  return theme === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : theme
}

/**
 * Writes the theme onto <html>.
 *
 * `data-theme` is always the resolved value, so CSS only ever needs one dark
 * block. `color-scheme` is set alongside it so the browser renders form
 * controls, scrollbars and the caret to match, instead of leaving light
 * scrollbars on a dark page.
 */
export function applyTheme(theme) {
  if (typeof document === 'undefined') return

  const resolved = resolveTheme(theme)
  const root = document.documentElement

  root.setAttribute('data-theme', resolved)
  root.style.colorScheme = resolved

  // data-theme-choice records the raw choice, so the UI can show System
  // Default as selected while the page itself is painted dark.
  root.setAttribute('data-theme-choice', theme)
}

/**
 * Runs `onChange` whenever the OS theme flips, but only while the visitor has
 * actually chosen System Default. Choosing Light or Dark deliberately pins the
 * appearance, so an OS change must not override it.
 */
export function watchSystemTheme(theme, onChange) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {}
  }

  const query = window.matchMedia('(prefers-color-scheme: dark)')
  const handler = () => {
    if (readStoredTheme() === 'system') onChange()
  }

  query.addEventListener('change', handler)
  return () => query.removeEventListener('change', handler)
}

/**
 * Applies the stored theme before React mounts.
 *
 * Called from a small inline script in index.html so a returning visitor with
 * Dark selected never sees a flash of the light theme while the bundle loads.
 * Kept dependency-free and defensive because it runs with no error handling
 * around it.
 */
export function bootstrapTheme() {
  let theme = 'system'
  try {
    const stored = window.localStorage.getItem(THEME_KEY)
    if (isThemeValue(stored)) theme = stored
  } catch {
    /* storage unavailable: fall back to following the system */
  }

  const resolved =
    theme === 'system'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : theme

  document.documentElement.setAttribute('data-theme', resolved)
  document.documentElement.setAttribute('data-theme-choice', theme)
  document.documentElement.style.colorScheme = resolved
}

/** Persists a new choice and paints it. Returns the theme to store in state. */
export function selectTheme(theme) {
  const next = isThemeValue(theme) ? theme : 'system'
  storeTheme(next)
  applyTheme(next)
  return next
}