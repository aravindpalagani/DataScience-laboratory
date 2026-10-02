import { SITE } from '../config/site.js'
import { useContent } from '../store/ContentContext.jsx'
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
 * become editable in Developer Mode without changing this component's layout.
 */
export default function UniversityHeaderCard() {
  const { site, isDefaultLogo, devMode, openDevPanel } = useContent()
  const { logo } = site

  /*
   * The shipped logo is a wide wordmark; the small header/footer marks crop into
   * the emblem with a transform. A replacement logo is a different image, so the
   * crop is dropped for it and the artwork is contained instead.
   */
  const markClass = isDefaultLogo ? 'brand__mark' : 'brand__mark brand__mark--full'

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
          {devMode && (
            <button
              type="button"
              className="dev-inline-edit"
              onClick={openDevPanel}
              aria-label="Edit university name, laboratory name and subject code"
            >
              <Icon name="fileText" size={13} />
              Edit text
            </button>
          )}

          <h1 className="uni-card__university" id="uni-card-title">
            {site.universityNameDisplay}
          </h1>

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