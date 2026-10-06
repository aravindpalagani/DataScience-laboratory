import { Link, Navigate, useParams } from 'react-router-dom'
import { getAdjacentSections, getSectionById } from '../data/experiments.js'
import { useExperiment } from '../store/ContentContext.jsx'
import { sectionPath } from '../components/ContextBar.jsx'
import CodeBlock from '../components/CodeBlock.jsx'
import FileDownload from '../components/FileDownload.jsx'
import Icon from '../components/Icon.jsx'
import OutputBlock from '../components/OutputBlock.jsx'
import RichContent from '../components/RichContent.jsx'
import PartVideo from '../components/PartVideo.jsx'

/**
 * Experiment section detail view.
 *
 * Left: the lesson video, which plays normally with the browser's own
 * transport. Right: the heading, the written explanation, the complete code
 * listing and the captured result.
 */
export default function SectionDetailPage() {
  const { experimentId, sectionId } = useParams()

  const experiment = useExperiment(experimentId)
  const section = getSectionById(experiment, sectionId)

  if (!experiment || !section) return <Navigate to="/not-found" replace />

  const { previous, next } = getAdjacentSections(experiment, sectionId)
  const heading = `Part ${section.sectionLetter}. ${section.sectionTitle}`

  return (
    <>
      <div className="detail">
        {/* ------------------------------------------------ video column */}
        <div className="detail__media">
          <div className="detail__media-stack">
            {/*
              This part's own video, and only its own. The component reads the
              video from the part it was handed, so no other part's video - and no
              shared placeholder clip - can appear here. A part with no video
              says so rather than borrowing one.
            */}
            <PartVideo part={section} heading={heading} variant="player" />

            <div className="link-field" style={{ cursor: 'default' }}>
              <span className="link-field__icon link-field__icon--link" aria-hidden="true">
                <Icon name="video" size={18} />
              </span>
              <span className="link-field__text">
                <span className="link-field__label">Part</span>
                <span className="link-field__url">
                  {experiment.displayNumber} &middot; {heading}
                </span>
              </span>
            </div>

            {/* Jump links make the long page navigable without scrolling back up. */}
            <nav className="chip-row" aria-label="On this page">
              {section.summary && (
                <a className="chip" href="#summary">
                  Jump to summary
                </a>
              )}
              {section.code && (
                <a className="chip" href="#code">
                  Jump to code
                </a>
              )}
              {section.output && (
                <a className="chip" href="#result">
                  Jump to result
                </a>
              )}
              <Link className="chip" to={`/experiments/${experiment.id}/overview`}>
                Back to part list
              </Link>
            </nav>
          </div>
        </div>

        {/* -------------------------------------------- content column */}
        <article className="detail__body">
          <header className="detail__heading">
            <span className="detail__exp-no">
              <Icon name="flask" size={13} />
              {experiment.displayNumber}
            </span>
            <h1 className="detail__section-title">
              <span className="mono">{section.sectionLetter}.</span> {section.sectionTitle}
            </h1>
            <p className="page-head__lead">
              {experiment.experimentName}
            </p>

            {/*
              No menu on this heading.

              Part fields live in the experiment editor - the single editor that
              already holds every part - which is reached from "+ ADD" on the home
              page. Putting a button in the heading would give the most-read block
              on the page a control whose only job is to find that editor.
            */}
          </header>

          {/* ------------------------------------------- summary */}
          {section.summary && (
            <section className="block" id="summary" aria-label={`${heading} summary`}>
              <p className="block__label">
                <Icon name="fileText" size={15} />
                Summary
              </p>
              <RichContent blocks={section.blocks} description={section.summary} />
            </section>
          )}

          {/* ------------------------------------------- explanation */}
          <section className="block" aria-label={`${heading} explanation`}>
            <p className="block__label">
              <Icon name="fileText" size={15} />
              Explanation
            </p>
            <RichContent blocks={section.blocks} description={section.description} />
          </section>

          {/* ------------------------------------------- code */}
          {section.code && (
            <section className="block" id="code" aria-label="Complete code">
              <p className="block__label">
                <Icon name="code" size={15} />
                Code
              </p>
              <CodeBlock
                experiment={experiment}
                part={section}
                code={section.code}
                language={section.codeLanguage}
                fileName={section.codeFileName}
              />
            </section>
          )}

          {/* ------------------------------------------- files */}
          {(experiment.experimentFile || experiment.datasetFile) && (
            <section className="block" id="files" aria-label="Experiment files">
              <p className="block__label">
                <Icon name="fileText" size={15} />
                Experiment files
              </p>
              <div className="files">
                {experiment.experimentFile && (
                  <FileDownload
                    file={experiment.experimentFile}
                    label="Download Experiment File"
                  />
                )}
                {experiment.datasetFile && (
                  <FileDownload file={experiment.datasetFile} label="Download Dataset" />
                )}
              </div>
            </section>
          )}

          {/* ------------------------------------------ this part's datasets */}
          {section.datasetFiles.length > 0 && (
            <section className="block" id="datasets" aria-label="Dataset files for this part">
              {/*
                The count is in the label rather than in a separate sentence, so
                this matches how every other block on the page is headed and adds
                no new text style.
              */}
              <p className="block__label">
                <Icon name="fileText" size={15} />
                Dataset files ({section.datasetFiles.length})
              </p>

              <div className="files">
                {section.datasetFiles.map((file) => (
                  <FileDownload
                    key={file.path || file.url}
                    file={file}
                    label="Download dataset"
                  />
                ))}
              </div>
            </section>
          )}

          {/* ------------------------------------------- result */}
          {section.output && (
            <section className="block" id="result" aria-label="Result and output">
              <p className="block__label">
                <Icon name="terminal" size={15} />
                Result / Output
              </p>
              <OutputBlock output={section.output} label={section.outputLabel} />
            </section>
          )}

          {/* ------------------------------------------- prev / next */}
          <nav className="stepper" aria-label="Part navigation">
            {previous ? (
              <Link className="stepper__item" to={sectionPath(experiment.id, previous.id)}>
                <span className="stepper__icon" aria-hidden="true">
                  <Icon name="arrowLeft" size={16} />
                </span>
                <span className="stepper__text">
                  <span className="stepper__label">Previous</span>
                  <span className="stepper__title">
                    {previous.sectionLetter}. {previous.sectionTitle}
                  </span>
                </span>
              </Link>
            ) : (
              <button type="button" className="stepper__item" disabled>
                <span className="stepper__icon" aria-hidden="true">
                  <Icon name="arrowLeft" size={16} />
                </span>
                <span className="stepper__text">
                  <span className="stepper__label">Previous</span>
                  <span className="stepper__title">First section</span>
                </span>
              </button>
            )}

            {next ? (
              <Link
                className="stepper__item stepper__item--next"
                to={sectionPath(experiment.id, next.id)}
              >
                <span className="stepper__icon" aria-hidden="true">
                  <Icon name="arrowRight" size={16} />
                </span>
                <span className="stepper__text">
                  <span className="stepper__label">Next</span>
                  <span className="stepper__title">
                    {next.sectionLetter}. {next.sectionTitle}
                  </span>
                </span>
              </Link>
            ) : (
              <button type="button" className="stepper__item stepper__item--next" disabled>
                <span className="stepper__icon" aria-hidden="true">
                  <Icon name="arrowRight" size={16} />
                </span>
                <span className="stepper__text">
                  <span className="stepper__label">Next</span>
                  <span className="stepper__title">Last section</span>
                </span>
              </button>
            )}
          </nav>
        </article>
      </div>
    </>
  )
}
