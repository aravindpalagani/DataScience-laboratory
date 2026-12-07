import { useContent } from '../store/ContentContext.jsx'
import Icon from './Icon.jsx'

/**
 * The institutional header card that anchors the centre of the dashboard.
 *
 * Left: the official MBU artwork at its true aspect ratio, inside a bordered
 * plate so it reads as a mounted document rather than a floating image.
 * Right: university name, laboratory name, portal label and location.
 *
 * All copy comes from the content store, which seeds itself from
 * src/config/site.js - so the card renders exactly as before and the values
 * stay in one place.
 */
export default function UniversityHeaderCard() {
  const { site } = useContent()
  const { logo } = site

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
          <div className="uni-card__university" id="uni-card-title">
            {site.universityNameDisplay}
          </div>

          <p className="uni-card__lab">{site.labNameDisplay}</p>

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