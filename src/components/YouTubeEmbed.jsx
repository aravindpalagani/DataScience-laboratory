import { useState } from 'react'
import { isValidYouTubeId } from '../lib/format.js'
import Icon from './Icon.jsx'

/**
 * YouTube player with a click-to-load facade.
 *
 * The iframe is only mounted after an explicit click. Embedding eagerly would
 * pull roughly a megabyte of YouTube player JavaScript onto a page that may
 * never be watched, which is the single heaviest thing this portal could do.
 *
 * When no real video ID has been configured the component states that plainly
 * instead of mounting a player that would only show a YouTube error.
 */
export default function YouTubeEmbed({ videoId, title, fallbackLink }) {
  const [activated, setActivated] = useState(false)
  const ready = isValidYouTubeId(videoId)

  if (!ready) {
    return (
      <div className="yt yt--pending">
        <span className="yt__icon">
          <Icon name="youtube" size={22} />
        </span>
        <div className="yt--pending__text">
          <p className="yt--pending__title">Reference video not yet published</p>
          <p className="yt--pending__body">
            Set <code className="mono">youtubeVideoId</code> for this experiment in{' '}
            <code className="mono">src/data/experiments.js</code> to embed the recording. The
            published link is available below.
          </p>
        </div>
        {fallbackLink && (
          <a
            className="btn btn--ghost"
            href={fallbackLink}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open link
            <Icon name="externalLink" size={15} />
          </a>
        )}
      </div>
    )
  }

  if (activated) {
    return (
      <div className="yt">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    )
  }

  return (
    <div className="yt">
      <button
        type="button"
        className="yt__poster"
        onClick={() => setActivated(true)}
        aria-label={`Play the reference video: ${title}`}
      >
        <span className="yt__play">
          <Icon name="play" size={22} />
        </span>
        <span className="yt__label">Watch the reference video</span>
        <span className="yt__note">
          Loads from YouTube on demand. Nothing is fetched until you press play.
        </span>
      </button>
    </div>
  )
}
