import { useInView } from '../hooks/useInView.js'
import Icon from './Icon.jsx'

/**
 * Lesson video for the section detail page.
 *
 * Uses the native `controls` attribute here on purpose: the browser's own
 * transport gives play/pause, a scrub bar, volume and fullscreen with correct
 * keyboard support and assistive-technology labelling for free, and it behaves
 * exactly as the operating system expects.
 */
export default function VideoPlayer({
  src,
  sources,
  poster,
  title,
  hint = 'Lesson video',
  caption,
  label = 'Lesson video',
}) {
  const [ref, inView] = useInView({ rootMargin: '200px 0px' })

  const mediaSources = sources?.length ? sources : [{ src, type: 'video/mp4' }]

  return (
    <figure className="player" ref={ref}>
      <div className="player__head">
        <span className="player__title">{title}</span>
        <span className="player__hint">
          <Icon name="play" size={11} />
          {hint}
        </span>
      </div>

      <video
        controls
        preload={inView ? 'metadata' : 'none'}
        poster={poster}
        playsInline
        aria-label={`${label}: ${title}`}
      >
        {inView &&
          mediaSources.map((source) => (
            <source key={source.type} src={source.src} type={source.type} />
          ))}
        Your browser does not support embedded video. Use the link below to open
        the recording directly.
      </video>

      {caption && <figcaption className="player__caption mono">{caption}</figcaption>}
    </figure>
  )
}