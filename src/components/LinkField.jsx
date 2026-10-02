import { displayUrl } from '../lib/format.js'
import Icon from './Icon.jsx'

const ICON_FOR = {
  youtube: { name: 'youtube', className: 'link-field__icon--youtube' },
  github: { name: 'github', className: 'link-field__icon--github' },
  link: { name: 'link', className: 'link-field__icon--link' },
}

/**
 * A labelled, clickable URL row.
 * The whole row is the anchor, so there is one tab stop and a generous target.
 */
export default function LinkField({ label, url, kind = 'link' }) {
  const icon = ICON_FOR[kind] ?? ICON_FOR.link

  return (
    <a
      className="link-field"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      <span className={`link-field__icon ${icon.className}`} aria-hidden="true">
        <Icon name={icon.name} size={18} />
      </span>

      <span className="link-field__text">
        <span className="link-field__label">{label}</span>
        <span className="link-field__url">{displayUrl(url)}</span>
      </span>

      <span className="link-field__go" aria-hidden="true">
        <Icon name="arrowUpRight" size={17} />
      </span>
    </a>
  )
}
