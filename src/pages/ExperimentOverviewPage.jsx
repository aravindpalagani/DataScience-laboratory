import { Link, Navigate, useParams } from 'react-router-dom'
import { useExperiment, useContent } from '../store/ContentContext.jsx'
import { DevBar } from '../components/dev/DevBar.jsx'
import HoverVideoPreview from '../components/HoverVideoPreview.jsx'
import Icon from '../components/Icon.jsx'
import RichContent from '../components/RichContent.jsx'
import SectionList from '../components/SectionList.jsx'
import SummaryPanel from '../components/SummaryPanel.jsx'
import YouTubeEmbed from '../components/YouTubeEmbed.jsx'
import LinkField from '../components/LinkField.jsx'
import { VideoList } from '../components/VideoList.jsx'
import { isPlaceholderUrl } from '../lib/youtube.js'

/**
 * Experiment overview view.
 *
 * Left: the same ~10 second preview with identical hover-to-play behaviour.
 * Right: the clickable A / B / C ... section list.
 * Below: reference video, external links and the written summary.
 */
export default function ExperimentOverviewPage() {
  const { experimentId } = useParams()
  const experiment = useExperiment(experimentId)
  const { devMode, openDevPanel } = useContent()

  if (!experiment) return <Navigate to="/not-found" replace />

  const { overview } = experiment

  /*
   * A link counts as configured only when it is a real URL. The seed data
   * carries template values such as ".../watch?v=REPLACE_WITH_VIDEO_ID"; those
   * are preserved in storage but must not render as working links.
   */
  const hasYouTube = !isPlaceholderUrl(experiment.youtubeLink)
  const hasGitHub = !isPlaceholderUrl(experiment.githubLink)

  return (
    <>
      {devMode && (
        <DevBar onOpen={openDevPanel}>
          <span className="dev-hint">{experiment.displayNumber}</span>
        </DevBar>
      )}

      <div className="page-head">
        <div className="page-head__text">
          <span className="badge badge--red">{experiment.displayNumber}</span>
          <h1 className="page-head__title">Overview</h1>
          <p className="page-head__lead">{experiment.experimentName}</p>
        </div>
        <span className="badge badge--navy">
          <Icon name="layers" size={12} />
          {experiment.sectionCount} {experiment.sectionCount === 1 ? 'part' : 'parts'}
        </span>
      </div>

      {/* ------------------------------------- video + section list */}
      <div className="split">
        <div className="detail__media-stack">
          <HoverVideoPreview
            sources={experiment.previewSources}
            poster={experiment.previewPoster}
            title={experiment.experimentName}
          />
          <p className="search__meta" style={{ marginTop: 0 }}>
            <span>Hover the preview to play, move away to rewind.</span>
          </p>
        </div>

        <SectionList experiment={experiment} />
      </div>

      {/* ------------------------------------------------- introduction */}
      <section className="card card--pad" style={{ marginTop: 'var(--sp-8)' }}>
        <div className="card__head">
          <h2 className="card__title">Introduction</h2>
          <span className="badge">
            <Icon name="fileText" size={12} />
            Overview
          </span>
        </div>
        <p className="rich__p">{overview.lead}</p>
      </section>

      {/* ------------------------------------------------- dataset */}
      <section className="card card--pad" style={{ marginTop: 'var(--sp-5)' }}>
        <div className="card__head">
          <h2 className="card__title">Dataset</h2>
          <span className="badge badge--navy">
            <Icon name="database" size={12} />
            {overview.dataset.fields.length} columns
          </span>
        </div>

        <div className="dataset">
          <div className="dataset__meta">
            <span className="dataset__file">
              <Icon name="fileText" size={14} />
              {overview.dataset.name}
            </span>
            <p className="dataset__desc">{overview.dataset.description}</p>
          </div>

          <div className="dataset__grid">
            {overview.dataset.fields.map((field) => (
              <div className="dataset__field" key={field.name}>
                <div className="dataset__field-top">
                  <span className="dataset__field-name">{field.name}</span>
                  <span className="badge badge--navy">{field.type}</span>
                </div>
                <span className="dataset__field-note">{field.note}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------- objectives & outcomes */}
      <div
        style={{
          display: 'grid',
          gap: 'var(--sp-5)',
          gridTemplateColumns: 'repeat(auto-fit, minmax(17rem, 1fr))',
          marginTop: 'var(--sp-5)',
        }}
      >
        <section className="card card--pad">
          <div className="card__head">
            <h2 className="card__title">Objectives</h2>
            <Icon name="listOrdered" size={18} />
          </div>
          <ul className="rich__list">
            {overview.highlights.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section className="card card--pad">
          <div className="card__head">
            <h2 className="card__title">Outcomes</h2>
            <Icon name="sparkles" size={18} />
          </div>
          <ul className="rich__list">
            {overview.outcomes.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <div className="name-panel__meta" style={{ marginTop: 'var(--sp-4)' }}>
            {overview.tools.map((tool) => (
              <span className="chip" key={tool}>
                {tool}
              </span>
            ))}
          </div>
        </section>
      </div>

      {/* ------------------------------------------- experiment resources
          Both sections hide themselves when no real link has been configured,
          so an experiment without them shows no empty or broken blocks.
          The original template URLs are still stored, but are recognised as
          placeholders rather than rendered as working links. */}
      {(hasYouTube || hasGitHub || devMode) && (
        <section className="resource" style={{ marginTop: 'var(--sp-8)' }}>
          {hasYouTube && (
            <>
              <p className="resource__label">
                <Icon name="youtube" size={15} />
                YouTube Video
              </p>
              <YouTubeEmbed
                videoId={experiment.youtubeVideoId}
                title={`${experiment.displayNumber} - ${experiment.shortName}`}
                fallbackLink={experiment.youtubeLink}
              />
            </>
          )}

          {(hasYouTube || hasGitHub) && (
            <p className="resource__label" style={hasYouTube ? { marginTop: 'var(--sp-4)' } : undefined}>
              <Icon name="link" size={15} />
              Resources
            </p>
          )}

          <div className="link-stack">
            {hasYouTube && (
              <LinkField label="YouTube Link" url={experiment.youtubeLink} kind="youtube" />
            )}
            {hasGitHub && <LinkField label="GitHub Link" url={experiment.githubLink} kind="github" />}
          </div>
        </section>
      )}

      {/* --------------------------------------------------- videos */}
      <div style={{ marginTop: 'var(--sp-6)' }}>
        <VideoList videos={experiment.videos} />
      </div>

      {/* --------------------------------------------------- summary */}
      <div style={{ marginTop: 'var(--sp-6)' }}>
        <SummaryPanel summary={experiment.summary} takeaways={experiment.takeaways} />
      </div>

      <div className="name-panel" style={{ marginTop: 'var(--sp-5)' }}>
        <p className="name-panel__label">
          <Icon name="layers" size={14} />
          Continue
        </p>
        <p className="rich__p">
          Open any section above to watch its walkthrough, read the written explanation and study
          the complete code with its captured result.
        </p>
        <div className="name-panel__meta">
          {experiment.sections.map((section) => (
            <Link
              className="chip"
              key={section.id}
              to={`/experiments/${experiment.id}/sections/${section.id}`}
            >
              {section.sectionLetter} &middot; {section.sectionTitle}
            </Link>
          ))}
        </div>
      </div>

      <div style={{ marginTop: 'var(--sp-6)' }}>
        <RichContent
          blocks={[
            {
              type: 'note',
              title: 'Replacing the recordings',
              text:
                'Preview clips, the YouTube embed and the repository link are all read from the experiment record. Swapping in real media needs no change to this page.',
            },
          ]}
        />
      </div>
    </>
  )
}
