import { isValidYouTubeId } from '../lib/format.js'
import Icon from './Icon.jsx'

/**
 * A supplementary YouTube reference, as a compact link rather than a player.
 *
 * WHY THERE IS NO PLAYER HERE
 * --------------------------
 * This section is a pointer to a supplementary tutorial, not content of its own. An
 * embedded player is roughly sixteen-nines tall, so it pushed the objectives, the
 * outcomes and the summary - the parts of the overview a student actually came for -
 * a full screen down. A link says the same thing in one line and leaves the page
 * intact.
 *
 * Two properties are kept from the player it replaces:
 *
 *   - Nothing is fetched from YouTube until the visitor asks for it. An embed would
 *     pull about a megabyte of player JavaScript onto a page that may never be
 *     watched; a link costs nothing.
 *   - The link opens in a new tab with rel="noopener noreferrer", so the video can
 *     never reach back into this page or navigate it.
 *
 * THE URL IS THE STORED ONE, UNCHANGED
 * ------------------------------------
 * This component never builds or rewrites a link. It renders `url` exactly as the
 * content document holds it, so the verified reference stays the verified reference
 * and there is no second place for a URL to be edited.
 *
 * When no real link is configured it says so and renders nothing clickable, rather
 * than producing a button that opens an empty page.
 */
export default function YouTubeReference({ url, videoId, title }) {
  const usable = Boolean(url) && isValidYouTubeId(videoId)

  if (!usable) {
    return (
      <div className="yt yt--pending">
        <span className="yt__icon">
          <Icon name="youtube" size={22} />
        </span>
        <div className="yt--pending__text">
          <p className="yt--pending__title">No reference video has been linked yet</p>
          <p className="yt--pending__body">
            A verified YouTube tutorial for this experiment can be added at any time. It will appear
            here as a single link.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="yt yt--link">
      <span className="yt__icon" aria-hidden="true">
        <Icon name="youtube" size={20} />
      </span>

      <span className="yt--link__text">
        <span className="yt--link__label">Reference video</span>
        <span className="yt--link__title">{title}</span>
      </span>

      <a
        className="btn btn--primary yt--link__btn"
        href={url}
        target="_blank"
        rel="noopener noreferrer"
      >
        <Icon name="play" size={14} />
        Watch on YouTube
        <Icon name="arrowUpRight" size={14} />
      </a>
    </div>
  )
}