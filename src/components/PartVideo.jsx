import { useCallback, useEffect, useRef, useState } from 'react'

import { youTubeEmbedUrl } from '../lib/youtube.js'
import Icon from './Icon.jsx'
import VideoPlayer from './VideoPlayer.jsx'
import YouTubeEmbed from './YouTubeEmbed.jsx'

/**
 * A PART's own video.
 *
 * Every place that shows a part's video uses this component: the part's own page,
 * the part list on the experiment overview, and the preview inside Developer
 * Mode. That is deliberate. One component means one part's video can never be
 * rendered in another part's slot, because the video is always read from the
 * part that was passed in - there is no shared or experiment-wide fallback here.
 *
 * Three modes, all reading the same `part.partVideo`:
 *
 *   player - a full player. A stored clip uses VideoPlayer; a YouTube link uses
 *            the embed.
 *   hover  - plays on mouse hover and stops and rewinds when the pointer leaves,
 *            which is the behaviour the existing preview cards already had.
 *   editor - a preview plus a caption naming the actual file.
 *
 * A part with no video shows an honest empty state. It is never filled in with a
 * generic clip: a placeholder video standing in for real content is worse than
 * an obvious gap, because it looks like the part has been done.
 */
export default function PartVideo({
  part,
  heading,
  variant = 'player',
  className = '',
}) {
  const video = part?.partVideo ?? null

  if (!video) {
    return <EmptyPartVideo variant={variant} heading={heading} className={className} />
  }

  if (variant === 'hover') {
    /* The <source> list lives on the part, so the whole part is passed down. */
    return (
      <HoverPartVideo
        part={part}
        video={video}
        title={heading}
        className={className}
      />
    )
  }

  return (
    <div className={`part-video part-video--${variant} ${className}`.trim()}>
      {video.kind === 'youtube' ? (
        <YouTubeEmbed videoId={video.youtubeVideoId} title={video.title || heading} />
      ) : (
        <VideoPlayer
          sources={part.partVideoSources}
          title={video.title || heading}
          caption={video.fileName}
          hint="Part video"
          label="Part video"
        />
      )}

      {variant === 'editor' && (
        <p className="part-video__caption">
          <Icon name="video" size={14} />
          {video.kind === 'youtube'
            ? `YouTube video - ${video.youtubeVideoId}`
            : video.fileName}
        </p>
      )}
    </div>
  )
}

/**
 * The state a part is genuinely in when it has no video of its own.
 *
 * Shown instead of borrowing a clip from elsewhere in the site.
 */
function EmptyPartVideo({ variant, heading, className }) {
  return (
    <div
      className={`part-video part-video--${variant} part-video--empty ${className}`.trim()}
      data-empty="true"
      data-part={heading || ''}
    >
      <div className="part-video__empty-body">
        <span className="part-video__empty-icon" aria-hidden="true">
          <Icon name="video" size={variant === 'player' ? 22 : 16} />
        </span>
        <p className="part-video__empty-text">
          <strong>No video for this part yet.</strong>
          <span>
            {variant === 'editor'
              ? 'Upload a video for this part, or paste a YouTube link. It will only appear on this part.'
              : 'The video for this part has not been added.'}
          </span>
        </p>
      </div>
    </div>
  )
}

/**
 * Hover-to-play preview.
 *
 * A stored clip is played by the browser's own element. A YouTube link cannot be
 * played by a <video> tag, so the embed is mounted on hover instead of being
 * shown as a still image - the requirement is the actual video, not a picture of
 * it.
 *
 * Leaving the pointer stops the clip and rewinds it to the first frame, so the
 * next hover starts from the beginning. If autoplay is refused, the still frame
 * stays, which is the browser's choice and not a failure to render.
 */
function HoverPartVideo({ part, video, title, className }) {
  const videoRef = useRef(null)
  const [activated, setActivated] = useState(false)

  const start = useCallback(() => {
    if (video.kind === 'youtube') {
      setActivated(true)
      return
    }

    const element = videoRef.current
    if (!element) return
    // Autoplay may be refused; the first frame simply stays visible.
    element.play().catch(() => {})
  }, [video.kind])

  const stop = useCallback(() => {
    setActivated(false)

    const element = videoRef.current
    if (!element) return
    element.pause()
    /* Rewind, so the preview resets rather than resuming mid-clip. */
    element.currentTime = 0
  }, [])

  useEffect(() => () => setActivated(false), [])

  const isYouTube = video.kind === 'youtube'

  return (
    <div
      className={`part-video part-video--hover ${className}`.trim()}
      onMouseEnter={start}
      onMouseLeave={stop}
      onFocus={start}
      onBlur={stop}
    >
      {isYouTube ? (
        activated ? (
          <iframe
            className="part-video__embed"
            src={youTubeEmbedUrl(video.youtubeVideoId, { autoplay: true })}
            title={video.title || title || 'Part video'}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          /*
           * A YouTube clip cannot be played by a <video> tag, and using a
           * thumbnail would mean showing a still image in place of the video.
           * So this is a labelled tile: hovering mounts the real embed and plays
           * it. The actual video is what appears, never a picture of it.
           */
          <span className="part-video__tile" aria-hidden="true">
            <Icon name="play" size={14} />
            <span className="part-video__tile-text">{video.youtubeVideoId}</span>
          </span>
        )
      ) : (
        <>
          <video
            ref={videoRef}
            className="part-video__media"
            muted
            loop
            playsInline
            preload="metadata"
            aria-label={`${title || 'Part'} video preview`}
          >
            {(part.partVideoSources || []).map((source) => (
              <source key={source.src} src={source.src} type={source.type} />
            ))}
          </video>

          <span className="part-video__badge" aria-hidden="true">
            <Icon name="play" size={12} />
          </span>
        </>
      )}
    </div>
  )
}