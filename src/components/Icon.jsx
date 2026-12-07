/**
 * Icon set.
 *
 * Hand-picked inline SVGs on a single 24x24 grid with a consistent 1.7px
 * stroke, so the whole interface shares one drawing language. Inline rather
 * than a font or sprite sheet: no extra request, no FOIT, and every glyph
 * inherits `currentColor` from its container.
 */

const ICONS = {
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.6-3.6" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  check: <path d="m4.5 12.5 5 5 10-11" />,
  checkCircle: (
    <>
      <circle cx="12" cy="12" r="8.75" />
      <path d="m8 12.2 2.8 2.8L16.2 9.5" />
    </>
  ),
  arrowLeft: (
    <>
      <path d="M19 12H5" />
      <path d="m11 18-6-6 6-6" />
    </>
  ),
  arrowRight: (
    <>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </>
  ),
  chevronRight: <path d="m9.5 6 6 6-6 6" />,
  chevronLeft: <path d="m14.5 6-6 6 6 6" />,
  chevronDown: <path d="m6 9.5 6 6 6-6" />,
  /*
   * A downward arrow, for "download this file". Distinct from arrowUpRight,
   * which reads as leaving the site.
   */
  arrowDown: (
    <>
      <path d="M12 4v10" />
      <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
      <path d="M5 19h14" />
    </>
  ),
  arrowUpRight: (
    <>
      <path d="M7 17 17 7" />
      <path d="M8.75 7H17v8.25" />
    </>
  ),
  externalLink: (
    <>
      <path d="M14 4h6v6" />
      <path d="m20 4-8.5 8.5" />
      <path d="M18 14v4.5A1.5 1.5 0 0 1 16.5 20h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" />
    </>
  ),
  home: (
    <>
      <path d="m3 10.2 9-6.8 9 6.8" />
      <path d="M5.2 9.3V20h13.6V9.3" />
      <path d="M9.6 20v-5.6h4.8V20" />
    </>
  ),
  play: (
    <path
      d="M7.6 4.9v14.2a1 1 0 0 0 1.53.85l10.7-7.1a1 1 0 0 0 0-1.7L9.13 4.05a1 1 0 0 0-1.53.85Z"
      fill="currentColor"
      stroke="none"
    />
  ),
  pause: (
    <>
      <rect x="6.75" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" stroke="none" />
      <rect x="13.65" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="2.5" />
      <path d="M15 9V6.5A2.5 2.5 0 0 0 12.5 4h-6A2.5 2.5 0 0 0 4 6.5v6A2.5 2.5 0 0 0 6.5 15H9" />
    </>
  ),
  code: (
    <>
      <path d="m9 8-4 4 4 4" />
      <path d="m15 8 4 4-4 4" />
      <path d="m13.5 5-3 14" />
    </>
  ),
  terminal: (
    <>
      <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
      <path d="m7.4 10 2.4 2-2.4 2" />
      <path d="M12.4 14.4h4.2" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8.5" r="3.6" />
      <path d="M4.6 20a7.4 7.4 0 0 1 14.8 0" />
    </>
  ),
  camera: (
    <>
      <path d="M3.5 8.5h3.2l1.5-2.2h7.6l1.5 2.2h3.2v10.2H3.5V8.5Z" />
      <circle cx="12" cy="13.2" r="3.4" />
    </>
  ),
  video: (
    <>
      <rect x="2.8" y="6" width="12.4" height="12" rx="2.6" />
      <path d="m15.2 10.6 4.2-2.6a.8.8 0 0 1 1.2.7v6.6a.8.8 0 0 1-1.2.7l-4.2-2.6" />
    </>
  ),
  book: (
    <>
      <path d="M4 5.6A1.6 1.6 0 0 1 5.6 4H10a2.5 2.5 0 0 1 2 1v12.6a2 2 0 0 0-2-1H5.6A1.6 1.6 0 0 1 4 15.2V5.6Z" />
      <path d="M20 5.6A1.6 1.6 0 0 0 18.4 4H14a2.5 2.5 0 0 0-2 1v12.6a2 2 0 0 1 2-1h4.4a1.6 1.6 0 0 0 1.6-1.6V5.6Z" />
    </>
  ),
  briefcase: (
    <>
      <rect x="3" y="7.5" width="18" height="12.5" rx="2.2" />
      <path d="M9 7.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.5" />
      <path d="M3 12.5h18" />
      <path d="M10 12.5v2h4v-2" />
    </>
  ),
  layers: (
    <>
      <path d="m12 3 8.5 4.7L12 12.4 3.5 7.7 12 3Z" />
      <path d="m3.5 12.6 8.5 4.7 8.5-4.7" />
    </>
  ),
  flask: (
    <>
      <path d="M9.6 3.5v5.3L4.6 17.4A1.9 1.9 0 0 0 6.3 20.3h11.4a1.9 1.9 0 0 0 1.7-2.9l-5-8.6V3.5" />
      <path d="M8.2 3.5h7.6" />
      <path d="M7.4 14.6h9.2" />
    </>
  ),
  fileText: (
    <>
      <path d="M14 3.5H7.5A1.5 1.5 0 0 0 6 5v14a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 18 19V7.5L14 3.5Z" />
      <path d="M13.6 3.6V8H18" />
      <path d="M9 12.6h6M9 16h4.2" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20.2h16" />
      <rect x="5.6" y="11" width="3.4" height="6" rx="1" />
      <rect x="10.3" y="6.8" width="3.4" height="10.2" rx="1" />
      <rect x="15" y="13.4" width="3.4" height="3.6" rx="1" />
    </>
  ),
  database: (
    <>
      <ellipse cx="12" cy="6" rx="7.4" ry="3" />
      <path d="M4.6 6v6c0 1.66 3.31 3 7.4 3s7.4-1.34 7.4-3V6" />
      <path d="M4.6 12v6c0 1.66 3.31 3 7.4 3s7.4-1.34 7.4-3v-6" />
    </>
  ),
  cloudSun: (
    <>
      <path d="M12 2v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="M20 12h2" />
      <path d="m19.07 4.93-1.41 1.41" />
      <path d="M15.947 12.65a4 4 0 0 0-5.925-4.128" />
      <path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.4V12l3 2" />
    </>
  ),
  link: (
    <>
      <path d="M10 14a4 4 0 0 0 5.66 0l2.4-2.4a4 4 0 1 0-5.66-5.66l-1.2 1.2" />
      <path d="M14 10a4 4 0 0 0-5.66 0l-2.4 2.4a4 4 0 1 0 5.66 5.66l1.2-1.2" />
    </>
  ),
  inbox: (
    <>
      <path d="M4 13.2h4.1l1.5 2.6h4.8l1.5-2.6H20" />
      <path d="M5.5 5.5 4 13.2v4.3A1.5 1.5 0 0 0 5.5 19h13a1.5 1.5 0 0 0 1.5-1.5v-4.3l-1.5-7.7A1.5 1.5 0 0 0 17 4.5H7a1.5 1.5 0 0 0-1.5 1Z" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.75" />
      <path d="M12 11.2v5" />
      <path d="M12 7.9h.01" />
    </>
  ),
  alert: (
    <>
      <path d="M10.6 4.4 2.9 17.7A1.6 1.6 0 0 0 4.3 20.1h15.4a1.6 1.6 0 0 0 1.4-2.4L13.4 4.4a1.6 1.6 0 0 0-2.8 0Z" />
      <path d="M12 9.6v4" />
      <path d="M12 16.8h.01" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11a8 8 0 0 0-14.6-4.4L4 8.7" />
      <path d="M4 4.5v4.2h4.2" />
      <path d="M4 13a8 8 0 0 0 14.6 4.4L20 15.3" />
      <path d="M20 19.5v-4.2h-4.2" />
    </>
  ),
  lightbulb: (
    <>
      <path d="M9.4 17.6h5.2" />
      <path d="M10.2 20.4h3.6" />
      <path d="M12 3.6a5.4 5.4 0 0 0-3.35 9.7c.6.48.95 1.2.95 1.95v.35h4.8v-.35c0-.75.35-1.47.95-1.95A5.4 5.4 0 0 0 12 3.6Z" />
    </>
  ),
  listOrdered: (
    <>
      <path d="M9.5 6.5h10M9.5 12h10M9.5 17.5h10" />
      <path d="M4 5.4h1.6V8.6" />
      <path d="M3.6 11.4h2L3.6 14h2" />
      <path d="M3.6 16.2h2L3.6 18.8h2" />
    </>
  ),
  filter: (
    <>
      <path d="M4 6.5h16" />
      <path d="M7 12h10" />
      <path d="M10 17.5h4" />
    </>
  ),
  sparkles: (
    <>
      <path d="m11 4 1.55 4.1L16.6 9.6 12.55 11 11 15.1 9.45 11 5.4 9.6l4.05-1.5L11 4Z" />
      <path d="m18 14.6.75 1.9 1.9.7-1.9.75L18 19.8l-.75-1.85-1.9-.75 1.9-.7L18 14.6Z" />
    </>
  ),
  hash: <path d="M5.2 9.2h13.6M5.2 14.8h13.6M10.4 4l-1.8 16M15.6 4l-1.8 16" />,
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3.1" />
    </>
  ),
  trash: (
    <>
      <path d="M4.5 7h15" />
      <path d="M9.5 7V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5V7" />
      <path d="M6.5 7l.8 11.6A1.5 1.5 0 0 0 8.8 20h6.4a1.5 1.5 0 0 0 1.5-1.4L17.5 7" />
      <path d="M10.5 11v5.5M13.5 11v5.5" />
    </>
  ),
  mapPin: (
    <>
      <path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z" />
      <circle cx="12" cy="10" r="2.6" />
    </>
  ),
  grid: (
    <>
      <rect x="3.8" y="3.8" width="7" height="7" rx="1.6" />
      <rect x="13.2" y="3.8" width="7" height="7" rx="1.6" />
      <rect x="3.8" y="13.2" width="7" height="7" rx="1.6" />
      <rect x="13.2" y="13.2" width="7" height="7" rx="1.6" />
    </>
  ),
  youtube: (
    <g stroke="none" fill="currentColor">
      <path d="M21.6 7.2a2.55 2.55 0 0 0-1.78-1.8C18.24 5 12 5 12 5s-6.24 0-7.82.4A2.55 2.55 0 0 0 2.4 7.2 26.6 26.6 0 0 0 2 12a26.6 26.6 0 0 0 .4 4.8 2.55 2.55 0 0 0 1.78 1.8C5.76 19 12 19 12 19s6.24 0 7.82-.4a2.55 2.55 0 0 0 1.78-1.8A26.6 26.6 0 0 0 22 12a26.6 26.6 0 0 0-.4-4.8Z" />
      <path d="M10.1 14.85V9.15L15.1 12l-5 2.85Z" fill="#fff" />
    </g>
  ),
  github: (
    <g stroke="none" fill="currentColor">
      <path d="M12 2.2A9.8 9.8 0 0 0 8.87 21.35c.49.09.67-.21.67-.47v-1.83c-2.73.59-3.31-1.16-3.31-1.16-.45-1.14-1.09-1.44-1.09-1.44-.89-.61.07-.6.07-.6.98.07 1.5 1.01 1.5 1.01.88 1.5 2.3 1.07 2.86.82.09-.63.34-1.07.62-1.32-2.18-.25-4.47-1.09-4.47-4.84 0-1.07.38-1.95 1.01-2.63-.1-.25-.44-1.25.1-2.6 0 0 .82-.26 2.7 1a9.3 9.3 0 0 1 4.93 0c1.88-1.26 2.7-1 2.7-1 .54 1.35.2 2.35.1 2.6.63.68 1.01 1.56 1.01 2.63 0 3.76-2.29 4.59-4.48 4.83.36.31.67.91.67 1.84v2.89c0 .26.18.57.68.47A9.8 9.8 0 0 0 12 2.2Z" />
    </g>
  ),
  /*
   * The three-dot control that opens a contextual menu.
   *
   * Drawn as three dots rather than reusing another glyph: this is the single
   * affordance a visitor must recognise, and a generic "list" or "filter" icon
   * would read as a filter. Three filled circles at the standard menu spacing.
   */
  more: (
    <g stroke="none" fill="currentColor">
      <circle cx="12" cy="5.2" r="1.75" />
      <circle cx="12" cy="12" r="1.75" />
      <circle cx="12" cy="18.8" r="1.75" />
    </g>
  ),
  linkedin: (
    <g stroke="none" fill="currentColor">
      <path d="M6.94 5.5a1.94 1.94 0 1 1-3.88 0 1.94 1.94 0 0 1 3.88 0ZM3.2 8.93h3.55V21H3.2V8.93Zm5.68 0h3.4v1.65h.05c.47-.86 1.63-1.76 3.35-1.76 3.58 0 4.24 2.24 4.24 5.16V21h-3.55v-5.53c0-1.32-.03-3.02-1.9-3.02-1.9 0-2.19 1.44-2.19 2.92V21H8.88V8.93Z" />
    </g>
  ),
  bell: (
    <>
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9Z" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </>
  ),
  smile: (
    <>
      <circle cx="12" cy="12" r="8.75" />
      <path d="M9 10c0-.5.2-1 .7-1.3s1-.4 1.5-.4 1.5 .2 1.5 .7c0 .4-.2 1-.7 1.3s-1 .4-1.5 .4-1.5-.2-1.5-.7Z" />
      <circle cx="9.5" cy="9.5" r="1" />
      <circle cx="14.5" cy="9.5" r="1" />
    </>
  ),
  instagram: (
    <g stroke="none" fill="currentColor">
      <path d="M12 2.9c2.96 0 3.31.01 4.48.06 1.08.05 1.67.23 2.06.38.52.2.89.44 1.28.83.39.39.63.76.83 1.28.15.39.33.98.38 2.06.05 1.17.06 1.52.06 4.49s-.01 3.32-.06 4.49c-.05 1.08-.23 1.67-.38 2.06-.2.52-.44.89-.83 1.28-.39.39-.76.63-1.28.83-.39.15-.98.33-2.06.38-1.17.05-1.52.06-4.48.06s-3.31-.01-4.48-.06c-1.08-.05-1.67-.23-2.06-.38a3.4 3.4 0 0 1-1.28-.83 3.4 3.4 0 0 1-.83-1.28c-.15-.39-.33-.98-.38-2.06-.05-1.17-.06-1.52-.06-4.49s.01-3.32.06-4.49c.05-1.08.23-1.67.38-2.06.2-.52.44-.89.83-1.28.39-.39.76-.63 1.28-.83.39-.15.98-.33 2.06-.38C8.69 2.91 9.04 2.9 12 2.9Zm0 1.8c-2.9 0-3.23.01-4.37.06-.94.04-1.45.2-1.79.33-.45.18-.77.39-1.11.73-.34.34-.55.66-.73 1.11-.13.34-.29.85-.33 1.79-.05 1.14-.06 1.47-.06 4.28s.01 3.14.06 4.28c.04.94.2 1.45.33 1.79.18.45.39.77.73 1.11.34.34.66.55 1.11.73.34.13.85.29 1.79.33 1.14.05 1.47.06 4.37.06s3.23-.01 4.37-.06c.94-.04 1.45-.2 1.79-.33.45-.18.77-.39 1.11-.73.34-.34.55-.66.73-1.11.13-.34.29-.85.33-1.79.05-1.14.06-1.47.06-4.28s-.01-3.14-.06-4.28c-.04-.94-.2-1.45-.33-1.79a3 3 0 0 0-.73-1.11 3 3 0 0 0-1.11-.73c-.34-.13-.85-.29-1.79-.33C15.23 4.71 14.9 4.7 12 4.7Zm0 3.06a4.24 4.24 0 1 1 0 8.48 4.24 4.24 0 0 1 0-8.48Zm0 6.99a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5Zm5.4-7.16a.99.99 0 1 1-1.98 0 .99.99 0 0 1 1.98 0Z" />
    </g>
  ),
}

export default function Icon({ name, size = 20, strokeWidth = 1.7, className = '', title, ...rest }) {
  const glyph = ICONS[name]
  if (!glyph) return null

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : 'true'}
      focusable="false"
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      {glyph}
    </svg>
  )
}
