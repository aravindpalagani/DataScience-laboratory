import { useState } from 'react'
import { isValidYouTubeId } from '../lib/format.js'
import { youTubeEmbedUrl } from '../lib/youtube.js'
import Icon from './Icon.jsx'

/**
 * One reference video on an experiment overview page.
 *
 * A YouTube video is embedded on demand rather than eagerly: the iframe costs
 * roughly a megabyte of player script, so it is only mounted after the student
 * presses play. An invalid link shows a clear message instead of a broken frame.
 */
export default function VideoListItem({ video }) {
  const [activated, setActivated] = useState(false)

  const embeddable = video.kind === 'youtube' && isValidYouTubeId(video.youtubeVideoId)

  return (
    <li className="video-item">
      <div className="video-item__frame">
        {embeddable && activated ? (
          <iframe
            src={youTubeEmbedUrl(video.youtubeVideoId, { autoplay: true })}
            title={video.title || 'Reference video'}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <div className="video-item__poster">
            {embeddable ? (
              <button
                type="button"
                className="video-item__play"
                onClick={() => setActivated(true)}
                aria-label={`Play video: ${video.title || 'Reference video'}`}
              >
                <Icon name="play" size={18} />
              </button>
            ) : (
              <span className="video-item__icon">
                <Icon name={video.kind === 'file' ? 'video' : 'alert'} size={22} />
              </span>
            )}
          </div>
        )}
      </div>

      <div className="video-item__text">
        <p className="video-item__title">
          {video.title || (
            <span className="video-item__untitled">Untitled video</span>
          )}
        </p>
        {video.description && <p className="video-item__desc">{video.description}</p>}
        {video.url && (
          <span className="video-item__links">
            <a
              className="video-item__link"
              href={video.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open video
              <Icon name="arrowUpRight" size={14} />
            </a>
            {/*
              Watch and download are both read-only, and both are available to a
              visitor without Developer Mode. Adding, editing and removing videos
              remains Developer Mode only, so nothing here is writable.
            */}
            <a
              className="video-item__link"
              href={video.url}
              download={video.title ? `${video.title}.mp4` : undefined}
              rel="noopener noreferrer"
            >
              Download video
              <Icon name="arrowDown" size={14} />
            </a>
          </span>
        )}
        {!embeddable && video.url && (
          <span className="video-item__warning">
            This link is not a usable YouTube URL, so the video is linked instead of embedded.
          </span>
        )}
      </div>
    </li>
  )
}

/** Renders nothing when an experiment has no videos. */
export function VideoList({ videos }) {
  if (!videos?.length) return null

  return (
    <section className="resource" aria-labelledby="videos-heading">
      <p className="resource__label" id="videos-heading">
        <Icon name="video" size={15} />
        Videos
      </p>
      <ul className="video-list">
        {videos.map((video) => (
          <VideoListItem key={video.id} video={video} />
        ))}
      </ul>
    </section>
  )
}