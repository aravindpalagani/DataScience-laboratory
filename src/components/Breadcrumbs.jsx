import { Link } from 'react-router-dom'
import Icon from './Icon.jsx'

/**
 * Breadcrumb trail.
 *
 * The final entry is rendered as the current page (not a link) with
 * `aria-current="page"`, which is what a screen reader announces as
 * "current page". Entries flagged `optional` collapse on narrow screens so the
 * trail never wraps onto a second line.
 */
export default function Breadcrumbs({ items }) {
  if (!items?.length) return null

  return (
    <nav className="breadcrumb" aria-label="Breadcrumb">
      <ol className="breadcrumb__list">
        {items.map((item, index) => {
          const isLast = index === items.length - 1
          return (
            <li
              key={`${item.label}-${index}`}
              className={item.optional ? 'breadcrumb__cell breadcrumb__cell--optional' : 'breadcrumb__cell'}
            >
              {index > 0 && (
                <span
                  className={item.optional ? 'breadcrumb__sep breadcrumb__sep--optional' : 'breadcrumb__sep'}
                  aria-hidden="true"
                >
                  <Icon name="chevronRight" size={15} />
                </span>
              )}
              {isLast || !item.to ? (
                <span className="breadcrumb__item" aria-current={isLast ? 'page' : undefined}>
                  {item.label}
                </span>
              ) : (
                <Link className="breadcrumb__item" to={item.to}>
                  {item.label}
                </Link>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
