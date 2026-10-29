import { useContent } from '../store/ContentContext.jsx'
import ContextMenu from './ContextMenu.jsx'
import Icon from './Icon.jsx'

/**
 * The institutional header card that anchors the centre of the dashboard.
 *
 * Left: the official MBU artwork at its true aspect ratio, inside a bordered
 * plate so it reads as a mounted document rather than a floating image.
 * Right: university name, laboratory name and the subject code line.
 *
 * All copy comes from the content store, which seeds itself from
 * src/config/site.js - so the card renders exactly as before, and the values
 * become editable from this card's own menu without changing its layout.
 *
 * The three-dot menu replaces the inline "Edit text" button that used to appear
 * only while editing was unlocked. Same destination, same editor, and it no
 * longer pushes the heading down when it appears.
 */
export default function UniversityHeaderCard() {
  const { site, isDefaultLogo, requestEdit } = useContent()
  const { logo } = site

  /*
   * The shipped logo is a wide wordmark; the small header/footer marks crop into
   * the emblem with a transform. A replacement logo is a different image, so the
   * crop is dropped for it and the artwork is contained instead.
   */
  const markClass = isDefaultLogo ? 'brand__mark' : 'brand__mark brand__mark--full'

  const menuItems = [
    {
      key: 'edit-site',
      label: 'Edit site content',
      icon: 'fileText',
      onSelect: () => requestEdit({ kind: 'site' }),
    },
  ]

  return (
    <section className="uni-card" aria-labelledby="uni-card-title">
      <div className="uni-card__inner">
        <div className="uni-card__logo">
          <img
            src={logo.src}
            width={logo.width}
            height={logo.height}
            alt={logo.alt}
            /* Locks the aspect ratio during load, so the layout never shifts. */
            style={{ aspectRatio: `${logo.width} / ${logo.height}` }}
            decoding="async"
            fetchpriority="high"
          />
        </div>

        <div className="uni-card__body">
          {/* Positioned against the card, not inside the text block, so adding it
              does not reflow the heading. */}
          <ContextMenu
            className="uni-card__menu"
            label="Site content options"
            items={menuItems}
          />

          <div className="uni-card__university" id="uni-card-title">
            {site.universityNameDisplay}
          </div>

          <p className="uni-card__lab">{site.labNameDisplay}</p>

          <p className="uni-card__subject">
            <span className="uni-card__subject-label">{site.subjectCodeLabel}:</span>
            <span className="uni-card__subject-value">{site.subjectCode}</span>
          </p>

          <div className="uni-card__meta">
            <span className="badge badge--navy">
              <Icon name="flask" size={13} />
              {site.portalLabel}
            </span>
            <span className="badge">
              <Icon name="mapPin" size={13} />
              {site.location}
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}