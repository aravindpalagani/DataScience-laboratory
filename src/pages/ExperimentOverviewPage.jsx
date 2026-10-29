import { Link, Navigate, useParams } from 'react-router-dom'
import useResolvedExperiment from '../hooks/useResolvedExperiment.js'
import FileDownload from '../components/FileDownload.jsx'
import HoverVideoPreview from '../components/HoverVideoPreview.jsx'
import Icon from '../components/Icon.jsx'
import RichContent from '../components/RichContent.jsx'
import RoutePending from '../components/RoutePending.jsx'
import SectionList from '../components/SectionList.jsx'
import SummaryPanel from '../components/SummaryPanel.jsx'
import YouTubeReference from '../components/YouTubeReference.jsx'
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
  const { experiment, pending } = useResolvedExperiment(experimentId)

  /*
   * A cold direct load of this URL used to end at /not-found.
   *
   * The first paint comes from the local cache, and an empty cache falls back to
   * the bundled seed - whose ids are not the published site's ids. Deciding "this
   * experiment does not exist" during that window was deciding it too early, and
   * the redirect was permanent because the real record arrived after the page had
   * already navigated away.
   *
   * So: wait for the shared document, and only then treat a missing record as the
   * answer it actually is. An id that genuinely does not exist still lands on
   * /not-found, and in-app navigation - where the document has long since arrived -
   * behaves exactly as before.
   */
  if (pending) return <RoutePending label="Loading this experiment" />
  if (!experiment) return <Navigate to="/not-found" replace />

  const { overview } = experiment

  /*
   * A link counts as configured only when it is a real URL. The seed data
   * carries template values such as ".../watch?v=REPLACE_WITH_VIDEO_ID"; those
   * are preserved in storage but must not render as working links.
   */
  const hasYouTube = !isPlaceholderUrl(experiment.youtubeLink)
  const hasGitHub = !isPlaceholderUrl(experiment.githubLink)

  /*
   * Experiments 1-6 predate these fields. Everything added below is
   * conditional, so their overview pages render exactly as before. Experiment
   * 7 onward supplies aim, theory, prerequisites, procedure, references and
   * downloadable files.
   */
  const theory = Array.isArray(overview.theory)
    ? overview.theory
    : overview.theory
      ? [overview.theory]
      : []
  const references = Array.isArray(experiment.references)
    ? experiment.references.filter((reference) => reference?.url)
    : []
  const hasDownloads = Boolean(
    experiment.experimentFile?.url || experiment.datasetFile?.url,
  )
  const hasResources = hasYouTube || hasGitHub || hasDownloads || references.length > 0


  return (
    <>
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

      {experiment.videoDisclosure && (
        <div style={{ marginTop: 'var(--sp-5)' }}>
          <RichContent
            blocks={[
              {
                type: 'note',
                tone: 'info',
                title: 'About these videos',
                text: experiment.videoDisclosure,
              },
            ]}
          />
        </div>
      )}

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

      {/* ------------------------------------------------------------- aim */}
      {overview.aim && (
        <section className="card card--pad" style={{ marginTop: 'var(--sp-5)' }}>
          <div className="card__head">
            <h2 className="card__title">Aim</h2>
            <Icon name="flask" size={18} />
          </div>
          <p className="rich__p">{overview.aim}</p>
        </section>
      )}

      {/* ----------------------------------------------------------- theory */}
      {theory.length > 0 && (
        <section className="card card--pad" style={{ marginTop: 'var(--sp-5)' }}>
          <div className="card__head">
            <h2 className="card__title">Theory</h2>
            <span className="badge">
              <Icon name="book" size={12} />
              Background
            </span>
          </div>
          {theory.map((paragraph, index) => (
            <p className="rich__p" key={index}>
              {paragraph}
            </p>
          ))}
        </section>
      )}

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
            {overview.dataset.source?.url && (
              <LinkField
                label={overview.dataset.source.label || 'Dataset source'}
                url={overview.dataset.source.url}
                kind="link"
              />
            )}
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

      {/* --------------------------------------- prerequisites & procedure */}
      {(overview.prerequisites?.length > 0 || overview.procedure?.length > 0) && (
        <div
          style={{
            display: 'grid',
            gap: 'var(--sp-5)',
            gridTemplateColumns: 'repeat(auto-fit, minmax(17rem, 1fr))',
            marginTop: 'var(--sp-5)',
          }}
        >
          {overview.prerequisites?.length > 0 && (
            <section className="card card--pad">
              <div className="card__head">
                <h2 className="card__title">Prerequisites</h2>
                <Icon name="checkCircle" size={18} />
              </div>
              <ul className="rich__list">
                {overview.prerequisites.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          )}

          {overview.procedure?.length > 0 && (
            <section className="card card--pad">
              <div className="card__head">
                <h2 className="card__title">Procedure</h2>
                <Icon name="listOrdered" size={18} />
              </div>
              <ol className="rich__steps">
                {overview.procedure.map((item) => (
                  <li key={item}>
                    <span>{item}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      )}

      {/* --------------------------------------- optional local setup
          Detailed installation steps live here once per experiment, collapsed
          by default. They are not repeated in each part's write-up, where they
          would compete with the explanation of the actual exercise. */}
      {overview.localSetup && (
        <section className="card card--pad setup" style={{ marginTop: 'var(--sp-5)' }}>
          <details className="setup__details">
            <summary className="setup__summary">
              <span className="setup__summary-main">
                <span className="setup__icon" aria-hidden="true">
                  <Icon name="terminal" size={18} />
                </span>
                <span>
                  <span className="setup__title">Local Setup Instructions</span>
                  <span className="setup__sub">
                    Optional &middot; for running this experiment outside the browser playground
                  </span>
                </span>
              </span>
              <span className="setup__chevron" aria-hidden="true">
                <Icon name="chevronDown" size={18} />
              </span>
            </summary>

            <div className="setup__body">
              {overview.localSetup.intro && (
                <p className="setup__intro">{overview.localSetup.intro}</p>
              )}
              <ol className="setup__steps">
                {overview.localSetup.steps.map((step, index) => (
                  <li key={index}>
                    <span>{step.text}</span>
                    {step.code && (
                      <pre className="setup__code">
                        <code>{step.code}</code>
                      </pre>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          </details>
        </section>
      )}

      {/* ------------------------------------------- experiment resources
          Both sections hide themselves when no real link has been configured,
          so an experiment without them shows no empty or broken blocks.
          The original template URLs are still stored, but are recognised as
          placeholders rather than rendered as working links.

          ONE YouTube reference, not two. The compact link above IS the reference,
          so the old "YouTube Link" row that used to sit under it is gone: the same
          URL is now offered twice on the page, once as a labelled button and once
          as a bare link row, which reads as a mistake rather than as two
          resources. The stored URL is untouched - it is rendered above, verbatim,
          by a component that cannot rewrite it.

          The Resources row below remains for GitHub, which has no button of its
          own. */}
      {hasResources && (
        <section className="resource" style={{ marginTop: 'var(--sp-8)' }}>
          {hasYouTube && (
            <>
              <p className="resource__label">
                <Icon name="youtube" size={15} />
                YouTube Video
              </p>
              <YouTubeReference
                videoId={experiment.youtubeVideoId}
                url={experiment.youtubeLink}
                title={`${experiment.displayNumber} - ${experiment.shortName}`}
              />
            </>
          )}

          {hasGitHub && (
            <>
              <p className="resource__label" style={{ marginTop: 'var(--sp-4)' }}>
                <Icon name="link" size={15} />
                Resources
              </p>
              <div className="link-stack">
                <LinkField label="GitHub Link" url={experiment.githubLink} kind="github" />
              </div>
            </>
          )}

          {hasDownloads && (
            <>
              <p className="resource__label" style={{ marginTop: 'var(--sp-4)' }}>
                <Icon name="arrowDown" size={15} />
                Downloads
              </p>
              <div className="files">
                {experiment.experimentFile?.url && (
                  <FileDownload
                    file={experiment.experimentFile}
                    label="Download Experiment File"
                  />
                )}
                {experiment.datasetFile?.url && (
                  <FileDownload file={experiment.datasetFile} label="Download Dataset" />
                )}
              </div>
            </>
          )}

          {references.length > 0 && (
            <>
              <p className="resource__label" style={{ marginTop: 'var(--sp-4)' }}>
                <Icon name="book" size={15} />
                References
              </p>
              <div className="link-stack">
                {references.map((reference) => (
                  <LinkField
                    key={`${reference.label}-${reference.url}`}
                    label={reference.label}
                    url={reference.url}
                    kind={reference.kind || 'link'}
                  />
                ))}
              </div>
            </>
          )}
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

      {overview.result && (
        <section className="card card--pad" style={{ marginTop: 'var(--sp-5)' }}>
          <div className="card__head">
            <h2 className="card__title">Result and Conclusion</h2>
            <Icon name="checkCircle" size={18} />
          </div>
          <p className="rich__p">{overview.result}</p>
        </section>
      )}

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

      {/*
        This is an administrator note, not student guidance. It stays on the
        original six experiments, whose pages are otherwise left exactly as they
        were, but is not shown on the later experiment pages where the student
        content should stay focused on the exercise.
      */}
      {experiment.experimentNumber <= 6 && (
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
      )}
    </>
  )
}
