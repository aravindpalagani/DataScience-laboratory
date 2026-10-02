import { useCallback, useRef, useState } from 'react'
import { useInView } from '../hooks/useInView.js'
import Icon from './Icon.jsx'

/**
 * ~10 second preview clip with hover-to-play behaviour.
 *
 * Deliberately not looping: the preview starts on pointer enter and pauses
 * again on leave, rewinding to the first frame so the poster state is restored
 * between visits. Play and pause events are the source of truth for the UI
 * state, so a browser that refuses to autoplay simply leaves the poster up
 * instead of desynchronising the badge.
 *
 * The `src` is only attached once the element approaches the viewport, which
 * keeps every preview off the network until it is actually needed.
 */
export default function HoverVideoPreview({
  src,
  sources,
  poster,
  title,
  duration = '0:10',
  hint = 'Hover to preview',
}) {
  const videoRef = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [wrapRef, inView] = useInView({ rootMargin: '200px 0px' })

  // Accept either an explicit source list or a single file path.
  const mediaSources = sources?.length
    ? sources
    : [{ src, type: 'video/mp4' }]

  const handlePlay = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    const attempt = video.play()
    // Autoplay may be refused; the poster simply stays visible in that case.
    if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {})
  }, [])

  const handleStop = useCallback((rewind = true) => {
    const video = videoRef.current
    if (!video) return
    video.pause()
    if (rewind) {
      video.currentTime = 0
      setProgress(0)
    }
  }, [])

  const handleToggle = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) handlePlay()
    else handleStop(false)
  }, [handlePlay, handleStop])

  return (
    <div
      ref={wrapRef}
      className={`hover-video${playing ? ' is-playing' : ''}`}
      onMouseEnter={handlePlay}
      onMouseLeave={() => handleStop(true)}
    >
      <video
        ref={videoRef}
        poster={poster}
        preload={inView ? 'metadata' : 'none'}
        muted
        playsInline
        loop={false}
        disablePictureInPicture
        tabIndex={-1}
        aria-hidden="true"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false)
          setProgress(0)
        }}
        onTimeUpdate={(event) => {
          const video = event.currentTarget
          const total = video.duration || 0
          setProgress(total ? video.currentTime / total : 0)
        }}
      >
        {/* Nothing is attached until the card approaches the viewport. */}
        {inView &&
          mediaSources.map((source) => (
            <source key={source.type} src={source.src} type={source.type} />
          ))}
      </video>

      <button
        type="button"
        className="hover-video__scrim"
        onClick={handleToggle}
        onFocus={handlePlay}
        onBlur={() => handleStop(true)}
        tabIndex={playing ? -1 : 0}
        aria-hidden={playing}
        aria-label={`Play preview of ${title}`}
      >
        <span className="hover-video__ring">
          <Icon name="play" size={26} />
        </span>
      </button>

      <span className="hover-video__duration" aria-hidden="true">
        {duration}
      </span>

      <span className="hover-video__pill" aria-hidden="true">
        <span className="hover-video__pill-dot" />
        {playing ? 'Playing' : hint}
      </span>

      <span className="hover-video__bar" aria-hidden="true">
        <span
          className="hover-video__bar-fill"
          style={{ transform: `scaleX(${progress})` }}
        />
      </span>
    </div>
  )
}
