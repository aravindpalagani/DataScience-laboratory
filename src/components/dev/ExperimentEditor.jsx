import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { useContent } from '../../store/ContentContext.jsx'
import { createEmptySection, VIDEO_KINDS } from '../../store/contentStore.js'
import { normaliseExperiment } from '../../data/experiments.js'
import { experimentPath } from '../ContextBar.jsx'
import { hasErrors, summarise, validateExperiment } from '../../lib/validation.js'
import { isPlaceholderUrl, parseYouTubeId } from '../../lib/youtube.js'
import { useUnsavedChangesWarning } from '../../store/toast.jsx'
import AddedToast from '../AddedToast.jsx'
import FileButton from '../FileButton.jsx'
import DatasetFilesField from '../DatasetFilesField.jsx'
import LinkField from '../LinkField.jsx'
import PartVideo from '../PartVideo.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import {
  CodeField,
  StringListField,
  TextAreaField,
  TextField,
} from './fields.jsx'
import Icon from '../Icon.jsx'

const clone = (value) =>
  typeof structuredClone === 'function'
    ? structuredClone(value)
    : JSON.parse(JSON.stringify(value))

/*
 * One editor, two ways in, and no second component.
 *
 *   editExperimentId the one record a contextual menu chose
 *   createNew        a blank form that creates nothing until it is saved
 *
 * Rendered with neither, it shows the management list - which is what "+ ADD"
 * opens. The list, the fields, the validation, the Save button, the Cancel button
 * and the delete confirmation are all the pieces that were already here.
 */
export default function ExperimentEditor({
  onSaved,
  createNew = false,
  onCreateNewHandled,
  editExperimentId = null,
  focusSectionId = null,
  subjectId = null,
}) {
  const {
    experiments: allExperiments,
    beginExperimentDraft,
    saveExperiment,
    deleteExperiment,
    moveExperiment,
  } = useContent()

  /*
   * A subject editor sees only that subject's catalogue. The records are still
   * the same shared collection; this filter is what makes "add, edit, delete"
   * inside one subject leave every other subject exactly as it was.
   */
  const experiments = useMemo(
    () =>
      subjectId
        ? allExperiments.filter((experiment) => experiment.subjectId === subjectId)
        : allExperiments,
    [allExperiments, subjectId],
  )

  const [openId, setOpenId] = useState(null)
  const [draft, setDraft] = useState(null)
  const [confirming, setConfirming] = useState(null)

  /*
   * True while the open draft is a brand-new experiment that has not been saved.
   *
   * It is the flag that separates "editing a record that already exists" from
   * "holding a record that exists nowhere yet", and it is what makes the two cases
   * behave differently in the only way they need to: change detection and
   * numbering.
   */
  const [isNew, setIsNew] = useState(false)

  /*
   * The pristine copy the draft started from, for the new-experiment case only.
   *
   * An unsaved experiment has no counterpart in the store to compare against, so
   * the blank record it was built from is kept here instead. Change detection is
   * then the same JSON comparison used everywhere else, and an untouched empty
   * form correctly reports no changes.
   */
  const [baseline, setBaseline] = useState(null)

  /*
   * Errors for the TOP Save button, exactly as before: set on save, cleared on
   * edit. This drives the original inline messages and is untouched.
   */
  const [errors, setErrors] = useState({})
  const [added, setAdded] = useState(false)


  /* The experiment currently being edited, for change detection. */
  const original = useMemo(
    () => (isNew ? null : experiments.find((experiment) => experiment.id === openId) || null),
    [experiments, openId, isNew],
  )

  // A deleted-elsewhere experiment should not leave a stale editor open.
  useEffect(() => {
    if (openId && !isNew && !original) {
      setOpenId(null)
      setDraft(null)
      setBaseline(null)
    }
  }, [openId, original, isNew])

  const startEdit = (experiment) => {
    setOpenId(experiment.id)
    setDraft(clone(experiment))
    setIsNew(false)
    setBaseline(null)
    setErrors({})
  }

  /*
   * Opened straight onto one record by a contextual menu.
   *
   * `editExperimentId` is the experiment whose card the visitor chose. Opening on
   * mount is what makes "Experiment \u22ee -> Edit" land on the form rather than on
   * the list, and it reuses startEdit unchanged rather than adding a second way in.
   *
   * The effect is guarded by openId being null when the panel is not asking for a
   * specific record, and `handledOpenRef` makes it exactly-once so React StrictMode
   * cannot open two drafts.
   */
  const handledOpenRef = useRef(null)
  useEffect(() => {
    if (!editExperimentId) return
    if (handledOpenRef.current === editExperimentId) return
    handledOpenRef.current = editExperimentId

    const target = experiments.find((experiment) => experiment.id === editExperimentId)
    if (target) startEdit(target)
  }, [editExperimentId, experiments])

  /*
   * Opens a BLANK form. It creates nothing.
   *
   * The record is built from the store's own counter so its final number will be
   * right, but it is never committed here, so it is not in the catalogue, not in
   * the local cache, and not in Supabase until Save. Closing this form therefore
   * leaves the catalogue exactly as it was - which is the whole point of routing
   * "+ ADD" through a management list instead of straight to a new record.
   */
  const startNew = () => {
    const blank = beginExperimentDraft(subjectId || 'data-science')
    const record = normaliseExperiment(blank, experiments.length)
    setOpenId(record.id)
    setDraft(clone(record))
    setIsNew(true)
    setBaseline(clone(record))
    setErrors({})
  }

  /*
   * The "+ ADD" request.
   *
   * `handledRef` is what makes this exactly-once. React StrictMode invokes an
   * effect twice in development, and `onCreateNewHandled` is a fresh function on
   * every render of the parent, so neither the dependency list nor a state flag
   * alone can be trusted to keep this to one run. Without the ref, a single click
   * on "+ ADD" creates two experiments.
   *
   * The ref starts FALSE, meaning "no request has been consumed yet". The flag
   * itself starts false too, and the effect's first action in that state is to
   * arm the ref rather than create anything - so the genuine first request, the
   * one that arrives after the flag turns true, is the one that runs.
   */
  const handledNewRequest = useRef(false)

  useEffect(() => {
    /* Flag down: nothing pending, so arm the guard for the next request. */
    if (!createNew) {
      handledNewRequest.current = false
      return
    }
    /* Flag up and already consumed: this is the duplicate, so ignore it. */
    if (handledNewRequest.current) return

    handledNewRequest.current = true
    startNew()
    onCreateNewHandled?.()
  }, [createNew, onCreateNewHandled])

  /*
   * Bring the requested part into view.
   *
   * Every part's fields live in one stacked card, so "Part \u22ee -> Edit Part" would
   * otherwise open the right experiment and leave the visitor to hunt for the part.
   * Scrolling is done in an effect after paint because the block only exists once
   * the draft is open.
   */
  const partAnchorId = focusSectionId ? `edit-part-${focusSectionId}` : null
  useEffect(() => {
    if (!partAnchorId || !draft) return undefined

    const frame = requestAnimationFrame(() => {
      document.getElementById(partAnchorId)?.scrollIntoView({ block: 'start' })
    })
    return () => cancelAnimationFrame(frame)
  }, [partAnchorId, draft])

  /*
   * Change detection, one comparison for both cases.
   *
   * An existing record is compared with the store's copy. A new one is compared
   * with the blank record it started from, so Save enables the moment the form is
   * actually filled in and stays disabled while it is untouched.
   */
  const reference = original || baseline
  const dirty = Boolean(draft) && Boolean(reference) && JSON.stringify(draft) !== JSON.stringify(reference)

  useUnsavedChangesWarning(Boolean(dirty), 'You have unsaved experiment changes.')


  

  const patch = (changes) => setDraft((current) => ({ ...current, ...changes }))
  const patchOverview = (changes) =>
    setDraft((current) => ({
      ...current,
      overview: { ...current.overview, ...changes },
    }))

  const patchSection = (sectionId, changes) =>
    setDraft((current) => ({
      ...current,
      sections: current.sections.map((section) =>
        section.id === sectionId ? { ...section, ...changes } : section,
      ),
    }))

  /** Attaches a video to one part, or clears it with null. */
  const patchSessionVideo = (sectionId, videoLink) =>
    patchSection(sectionId, { videoLink })

  const removeSessionVideo = (sectionId) => patchSection(sectionId, { videoLink: null })

  const addSection = () =>
    setDraft((current) => ({
      ...current,
      sections: [...current.sections, createEmptySection(current.sections.length)],
    }))

  const removeSection = (sectionId) =>
    setDraft((current) => ({
      ...current,
      sections: current.sections.filter((section) => section.id !== sectionId),
    }))

  /**
   * The TOP Save button's handler.
   *
   * Restored to exactly what it was: validate, report inline errors if any,
   * otherwise save and close. It does not wait for the database, does not show
   * progress, and its rules come from validateExperiment() alone - unchanged.
   */
  const handleSave = () => {
    const found = validateExperiment(draft)
    setErrors(found)
    if (hasErrors(found)) return

    // Drop the derived fields: they are recomputed from position on every read.
    const {
      displayNumber,
      sectionCount,
      searchIndex,
      previewSources,
      videoSources,
      ...record
    } = draft

    /*
     * New experiments are appended, so their number is the list length plus one.
     * An existing record keeps its current position, which is what makes deleting
     * the middle experiment renumber the rest.
     */
    const index = experiments.findIndex((e) => e.id === draft.id)

    saveExperiment({
      ...record,
      subjectId: record.subjectId || subjectId || 'data-science',
      experimentNumber: index === -1 ? experiments.length + 1 : index + 1,
    })
    /*
     * Confirm the addition here rather than when the form was opened: for a
     * brand-new experiment the thing being announced is the save, and it must not
     * be announced for a draft that was opened and then cancelled.
     */
    if (isNew) setAdded(true)
    setOpenId(null)
    setDraft(null)
    setBaseline(null)
    setIsNew(false)
  }

  /*
   * Closing the form without saving.
   *
   * For a brand-new experiment this is the interesting path: the draft existed
   * only in this component's state, so discarding it discards the whole thing.
   * Nothing was committed, so there is nothing to undo.
   */
  const cancel = () => {
    setOpenId(null)
    setDraft(null)
    setBaseline(null)
    setIsNew(false)
    setErrors({})
  }

  /*
   * The TOP Save button's click, wrapped rather than changed.
   *
   * handleSave() above is exactly what it has always been - same validation,
   * same rules, same immediate close - and this wrapper adds no behaviour of its
   * own: it calls handleSave() and reports upwards whether that save was allowed
   * to proceed. The panel uses that signal to enable the footer's Done button.
   *
   * The check reuses validateExperiment() purely as a read-only question. It does
   * not set state, does not save, and cannot change what handleSave does.
   */
  const onTopSaveClick = () => {
    handleSave()

    // Mirror handleSave's own guard: it returns early when this is non-empty.
    if (typeof onSaved === 'function' && !hasErrors(validateExperiment(draft))) {
      onSaved()
    }
  }

  /* ---------------------------------------------- videos */

  const patchVideo = (videoId, changes) =>
    setDraft((current) => ({
      ...current,
      videos: (current.videos || []).map((video) =>
        video.id === videoId ? { ...video, ...changes } : video,
      ),
    }))

  const addVideo = () =>
    setDraft((current) => ({
      ...current,
      videos: [
        ...(current.videos || []),
        {
          id: `video-${Date.now().toString(36)}`,
          title: '',
          description: '',
          kind: VIDEO_KINDS.YOUTUBE,
          url: '',
          youtubeVideoId: null,
          fileSrc: '',
          poster: '',
        },
      ],
    }))

  const removeVideo = (videoId) =>
    setDraft((current) => ({
      ...current,
      videos: (current.videos || []).filter((video) => video.id !== videoId),
    }))

  return (
    <div className="dev-stack">
      {/*
       * ---------------------------------------------- the management list
       *
       * This card is what "+ ADD" opens. It is a list of what already exists,
       * with Edit and Delete on every row, and it is inert on its own: rendering
       * it performs no writes at all. That is why opening "+ ADD" can never create
       * a placeholder, bump a count, or touch the catalogue - the only buttons
       * here that change anything are Edit, Delete, the reorder pair, and the add
       * button, and the add button only opens an empty form.
       */}
      <section className="dev-card" aria-label="Experiment list">
        <div className="dev-card__head">
          <h3 className="dev-card__title">Experiments</h3>
          <div className="dev-card__actions">
            <span className="badge badge--navy">{experiments.length}</span>
            <button type="button" className="btn btn--primary" onClick={startNew}>
              <Icon name="plus" size={16} />
              + Add new experiment
            </button>
          </div>
        </div>

        {experiments.length === 0 ? (
          <p className="dev-empty-note">
            No experiments. Use “+ Add new experiment” to create one — the site will show only what
            you add.
          </p>
        ) : (
          <div className="dev-lines">
            {experiments.map((experiment, index) => (
              <div className="dev-line" key={experiment.id}>
                <span className="badge badge--red mono" style={{ minWidth: '4.5rem', justifyContent: 'center' }}>
                  {experiment.displayNumber.replace('EXPERIMENT ', '')}
                </span>

                <span
                  className="dev-input"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {experiment.experimentName || 'Untitled experiment'}
                  </span>
                  <span className="mono" style={{ color: 'var(--ink-400)', fontSize: '0.75rem' }}>
                    {experiment.sectionCount} {experiment.sectionCount === 1 ? 'part' : 'parts'}
                  </span>
                </span>

                <button
                  type="button"
                  className="btn btn--ghost btn--icon"
                  aria-label={`Move ${experiment.experimentName} earlier`}
                  disabled={index === 0}
                  onClick={() => moveExperiment(experiment.id, -1)}
                >
                  <Icon name="chevronDown" size={16} style={{ transform: 'rotate(180deg)' }} />
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--icon"
                  aria-label={`Move ${experiment.experimentName} later`}
                  disabled={index === experiments.length - 1}
                  onClick={() => moveExperiment(experiment.id, 1)}
                >
                  <Icon name="chevronDown" size={16} />
                </button>
                <button type="button" className="btn" onClick={() => startEdit(experiment)}>
                  Edit
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--icon"
                  aria-label={`Delete ${experiment.experimentName}`}
                  onClick={() =>
                    setConfirming({
                      id: experiment.id,
                      message: `Are you sure you want to delete “${experiment.experimentName}”? This removes it from the site and renumbers the remaining experiments.`,
                    })
                  }
                >
                  <Icon name="trash" size={16} />
                </button>
              </div>
            ))}
          </div>
        )}

        <span className="dev-hint">
          Numbers are assigned from position, so deleting the middle experiment renumbers the rest
          automatically. Reordering buttons change which experiment each number belongs to.
        </span>
      </section>

      {/* ---------------------------------------------- editor */}
      {draft && (
        <>
          {/* -------- basics -------- */}
          <section className="dev-card" aria-label="Experiment details">
            <div className="dev-card__head">
              <h3 className="dev-card__title">
                {original ? `Editing ${original.displayNumber}` : 'New experiment'}
              </h3>
              <div className="dev-card__actions">
                {dirty && <span className="dev-hint">Unsaved changes</span>}
                <button type="button" className="btn" onClick={cancel}>
                  Cancel
                </button>
                <button type="button" className="btn btn--primary" onClick={onTopSaveClick} disabled={!dirty}>
                  <Icon name="check" size={16} />
                  Save
                </button>
              </div>
            </div>

            {hasErrors(errors) && (
              <div className="dev-status dev-status--error" role="alert">
                <Icon name="alert" size={16} />
                <span>{summarise(errors)}</span>
              </div>
            )}

            <div className="dev-grid">
              <TextField
                label="Experiment name"
                value={draft.experimentName}
                onChange={(v) => patch({ experimentName: v })}
                placeholder="Exploratory Data Analysis"
                full
                error={errors.experimentName}
              />
              <TextField
                label="Short name"
                value={draft.shortName}
                onChange={(v) => patch({ shortName: v })}
                placeholder="Used on cards and headings"
                hint="Shown on catalogue cards and page headings."
              />
              <TextField
                label="Tagline"
                value={draft.tagline}
                onChange={(v) => patch({ tagline: v })}
                placeholder="One line describing the experiment"
              />
            </div>

            <StringListField
              label="Search tags"
              items={draft.tags}
              onChange={(tags) => patch({ tags })}
              placeholder="pandas"
              hint="Extra words students can search for."
            />
          </section>

          {/* -------- overview / summary -------- */}
          <section className="dev-card" aria-label="Overview and summary">
            <div className="dev-card__head">
              <h3 className="dev-card__title">Overview, objective and summary</h3>
            </div>

            <TextAreaField
              label="Overview"
              value={draft.overview?.lead}
              onChange={(v) => patchOverview({ lead: v })}
              placeholder="What this experiment covers and why it matters."
              rows={5}
            />

            <TextAreaField
              label="Objective / description"
              value={draft.overview?.highlights?.join('\n')}
              onChange={(v) =>
                patchOverview({ highlights: v.split('\n').map((s) => s.trimStart()) })
              }
              placeholder={'One objective per line'}
              hint="One objective per line; these appear as the experiment's objectives."
              rows={5}
            />

            <StringListField
              label="Outcomes"
              items={draft.overview?.outcomes}
              onChange={(outcomes) => patchOverview({ outcomes })}
              placeholder="What the student should be able to do afterwards"
            />

            <StringListField
              label="Tools used"
              items={draft.overview?.tools}
              onChange={(tools) => patchOverview({ tools })}
              placeholder="pandas"
            />

            <TextAreaField
              label="Summary of experiment"
              value={(draft.summary || []).join('\n\n')}
              onChange={(v) => patch({ summary: v.split('\n\n').map((s) => s.trim()).filter(Boolean) })}
              placeholder="Summarise the experiment. Leave a blank line between paragraphs."
              hint="Separate paragraphs with a blank line. No length limit."
              rows={8}
            />

            <StringListField
              label="Key takeaways"
              items={draft.takeaways}
              onChange={(takeaways) => patch({ takeaways })}
              placeholder="One takeaway per line"
            />

            <div className="dev-grid">
              <TextField
                label="Dataset file name"
                value={draft.overview?.dataset?.name}
                onChange={(v) => patchOverview({ dataset: { ...draft.overview.dataset, name: v } })}
                placeholder="monthly_sales_expenses.csv"
              />
              <TextField
                label="Dataset description"
                value={draft.overview?.dataset?.description}
                onChange={(v) =>
                  patchOverview({ dataset: { ...draft.overview.dataset, description: v } })
                }
                placeholder="What the dataset contains"
              />

            {/*
             * Experiment File and Dataset File.
             *
             * Both are uploads, never typed names: the admin picks a file and
             * the real filename is preserved for the public download. These
             * controls exist only inside the editor panel.
             */}
            <FileButton
              label="Experiment File"
              value={draft.experimentFile ?? null}
              onChange={(file) => patch({ experimentFile: file })}
              folder="experimentFile"
              hint="Any file the students download for this experiment. The uploaded name is kept."
            />

            <FileButton
              label="Dataset File"
              value={draft.datasetFile ?? null}
              onChange={(file) => patch({ datasetFile: file })}
              folder="datasetFile"
              hint="The dataset itself, if it is a file. The uploaded name is kept."
            />
            </div>
          </section>

          {/* -------- video + links -------- */}
          {/*
            Links only.

            The "preview video", "preview poster" and "preview image" controls are
            gone. They configured ONE clip and ONE still that every part of the
            experiment looked the same through, which is exactly the generic-video
            problem. A part's video now lives on the part itself - see the
            "Part video" block under each part in the Parts card - and the
            video itself is the preview, so no still image is needed to stand in
            for it.

            These two links are unrelated to a part's video, so they are kept
            exactly as they were.
          */}
          <section className="dev-card" aria-label="Links">
            <div className="dev-card__head">
              <h3 className="dev-card__title">Links</h3>
            </div>

            <TextField
              label="YouTube URL"
              value={draft.youtubeLink === null ? '' : draft.youtubeLink}
              onChange={(v) => patch({ youtubeLink: v, youtubeVideoId: parseYouTubeId(v) })}
              placeholder="https://www.youtube.com/watch?v=..."
              error={errors.youtubeLink}
              hint={
                draft.youtubeLink && !isPlaceholderUrl(draft.youtubeLink)
                  ? parseYouTubeId(draft.youtubeLink)
                    ? 'Valid link — the player will appear on the overview page.'
                    : 'This does not look like a YouTube link yet.'
                  : 'Leave empty to hide the video section. Accepts watch, youtu.be, shorts and embed links.'
              }
            />

            <TextField
              label="GitHub repository URL"
              value={draft.githubLink === null ? '' : draft.githubLink}
              onChange={(v) => patch({ githubLink: v })}
              placeholder="https://github.com/…"
              error={errors.githubLink}
              hint="Leave empty to hide the GitHub link."
            />
          </section>

          {/* -------- videos -------- */}
          <section className="dev-card" aria-label="Videos">
            <div className="dev-card__head">
              <h3 className="dev-card__title">Videos</h3>
              <div className="dev-card__actions">
                <button type="button" className="btn" onClick={addVideo}>
                  <Icon name="plus" size={16} />
                  Add video
                </button>
              </div>
            </div>

            <span className="dev-hint">
              Add a YouTube link per reference video. To give a PART its own video, use the
              “Part video” block under that part in the Parts card above, which
              uploads a file as well as accepting a YouTube link.
            </span>

            {(draft.videos || []).length === 0 && (
              <p className="dev-empty-note">No videos yet. Use “Add video” to add one.</p>
            )}

            {(draft.videos || []).map((video, index) => (
              <div className="dev-card dev-card--plain" key={video.id}>
                <div className="dev-card__head">
                  <h4 className="dev-card__title">Video {index + 1}</h4>
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon"
                    aria-label={`Delete video ${index + 1}`}
                    onClick={() => removeVideo(video.id)}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>

                <TextField
                  id={`video-title-${index}`}
                  label="Video title"
                  value={video.title}
                  onChange={(v) => patchVideo(video.id, { title: v })}
                  placeholder="Guided walkthrough"
                />

                <TextField
                  id={`video-url-${index}`}
                  label="Video link"
                  value={video.url}
                  onChange={(v) =>
                    patchVideo(video.id, { url: v, youtubeVideoId: parseYouTubeId(v) })
                  }
                  placeholder="https://www.youtube.com/watch?v=…"
                  error={errors[`video.${video.id}.url`]}
                />

                <TextAreaField
                  label="Video description (optional)"
                  value={video.description}
                  onChange={(v) => patchVideo(video.id, { description: v })}
                  placeholder="What this video covers."
                  rows={2}
                />
              </div>
            ))}
          </section>

          {/* -------- parts, videos + code -------- */}
          <section className="dev-card" aria-label="Parts, videos, code and results">
            <div className="dev-card__head">
              <h3 className="dev-card__title">Parts, videos, code and results</h3>
              <div className="dev-card__actions">
                <button type="button" className="btn" onClick={addSection}>
                  <Icon name="plus" size={16} />
                  Add part
                </button>
              </div>
            </div>

            <span className="dev-hint">
              Each part keeps its own title, description, summary, video and code. Letters are
              assigned automatically (A, B, C …), so adding or removing a part renumbers the rest.
            </span>

            {(draft.sections || []).map((section, index) => {
              const letter = String.fromCharCode(65 + (index < 26 ? index : 0))
              return (
                <div
                  className="dev-card dev-card--plain"
                  key={section.id}
                  /* Anchor for "Part \u22ee": lets the panel scroll to this part.
                     Not a visible change - it adds no style and no label. */
                  id={`edit-part-${section.id}`}
                >
                  <div className="dev-card__head">
                    <h4 className="dev-card__title">
                      Part {letter} — {section.sectionTitle || 'Untitled'}
                    </h4>
                    <div className="dev-card__actions">
                      <button
                        type="button"
                        className="btn btn--ghost btn--icon"
                        aria-label={`Delete part ${letter}`}
                        onClick={() => setConfirming({
                          kind: 'section',
                          sectionId: section.id,
                          message: `Delete Part ${letter} (${section.sectionTitle || 'Untitled'})? Its summary, video, code and result will be removed from this experiment.`,
                        })}
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    </div>
                  </div>

                  <TextField
                    id={`session-title-${index}`}
                    label="Part title"
                    value={section.sectionTitle}
                    onChange={(v) => patchSection(section.id, { sectionTitle: v })}
                    placeholder="Implementation"
                    error={errors[`section.${section.id}.title`]}
                  />

                  <TextAreaField
                    id={`session-summary-${index}`}
                    label="Summary"
                    value={section.summary ?? ''}
                    onChange={(v) => patchSection(section.id, { summary: v })}
                    placeholder="One or two lines on what this part covers."
                    rows={2}
                    hint="Required. Shown at the top of the part page."
                    error={errors[`section.${section.id}.summary`]}
                  />

                  <TextAreaField
                    id={`session-description-${index}`}
                    label="Description"
                    value={section.description}
                    onChange={(v) => patchSection(section.id, { description: v })}
                    placeholder="Explain this part of the experiment."
                    rows={4}
                  />

                  {/*
                    THIS PART'S OWN VIDEO.

                    Each part carries its own video, so an experiment with N parts
                    supports N different videos. There is no shared "preview video"
                    field that every part inherits - choosing a video here changes
                    this part and nothing else.

                    The video itself is the preview: what is chosen is played back
                    straight away, so it is obvious which part the video belongs
                    to. A still image is not used as a stand-in.
                  */}
                  <fieldset className="dev-field dev-field--full part-video-field">
                    <legend className="dev-label dev-label--legend">
                      Part {letter} video
                    </legend>

                    <PartVideo
                      part={section}
                      heading={section.sectionTitle || `Part ${letter}`}
                      variant="editor"
                    />

                    <div className="part-video-field__actions">
                      <FileButton
                        label={`Upload video for Part ${letter}`}
                        value={
                          section.videoLink?.kind === 'file'
                            ? {
                                url: section.videoLink.url,
                                name: section.videoLink.fileName,
                                size: section.videoLink.size,
                                path: section.videoLink.path,
                              }
                            : null
                        }
                        folder="partVideo"
                        accept="video/*"
                        hint="MP4 or WebM. Stored in the lab-assets bucket and played on this part only."
                        onChange={(file) =>
                          patchSection(section.id, {
                            videoLink: file
                              ? {
                                  kind: 'file',
                                  url: file.url,
                                  path: file.path ?? null,
                                  size: file.size ?? null,
                                  fileName: file.name,
                                  title: section.videoLink?.title ?? '',
                                }
                              : null,
                          })
                        }
                      />

                      {section.videoLink && (
                        <button
                          type="button"
                          className="btn btn--ghost"
                          onClick={() => removeSessionVideo(section.id)}
                        >
                          <Icon name="trash" size={15} />
                          Remove
                        </button>
                      )}
                    </div>

                    <TextField
                      id={`session-video-title-${index}`}
                      label="Part video title"
                      value={section.videoLink?.title ?? ''}
                      onChange={(v) =>
                        patchSessionVideo(section.id, {
                          kind: section.videoLink?.kind === 'file' ? 'file' : 'youtube',
                          ...section.videoLink,
                          title: v,
                        })
                      }
                      placeholder="Walkthrough of this part"
                    />

                    {/*
                      YouTube is kept as a separate option, as required. It is
                      mutually exclusive with an uploaded file: one part shows one
                      video, and choosing one clears the other rather than leaving
                      both set.
                    */}
                    <TextField
                      id={`session-video-url-${index}`}
                      label="Part video - YouTube URL"
                      value={
                        section.videoLink?.kind === 'youtube' ? section.videoLink.url ?? '' : ''
                      }
                      onChange={(v) =>
                        patchSection(section.id, {
                          videoLink: v
                            ? {
                                kind: 'youtube',
                                url: v,
                                youtubeVideoId: parseYouTubeId(v),
                                title: section.videoLink?.title ?? '',
                              }
                            : null,
                        })
                      }
                      placeholder="https://www.youtube.com/watch?v=…"
                      error={errors[`section.${section.id}.video`]}
                      hint="Alternative to uploading a file. Paste a link to use YouTube instead."
                    />
                  </fieldset>

                  {/*
                    This part's own dataset files. Any number, added and removed
                    one at a time through the shared FileButton upload control -
                    no cap, and the original filename is kept so the public
                    download reads as the file that was actually chosen.
                  */}
                  <DatasetFilesField
                    label={`Part ${letter} dataset files`}
                    uploadLabel={`Upload a dataset for Part ${letter}`}
                    files={section.datasetFiles}
                    onChange={(datasetFiles) =>
                      patchSection(section.id, { datasetFiles })
                    }
                  />

                  {/*
                    This part's own repository or source link.

                    Separate from the experiment-level GitHub link on purpose: a lab
                    submission often has one repository for the whole experiment,
                    but a single part may be worked from its own notebook folder
                    or gist. Empty is a normal state - the part page then renders no
                    GitHub icon at all rather than a broken one.
                  */}
                  <TextField
                    id={`section-github-${index}`}
                    label="GitHub Repository / Source Link"
                    value={section.githubLink ?? ''}
                    onChange={(v) => patchSection(section.id, { githubLink: v })}
                    placeholder="https://github.com/you/repo"
                    hint="Optional. Shown as a GitHub link on this part's page. Leave empty to hide it."
                    error={errors[`section.${section.id}.githubLink`]}
                  />

                  {section.githubLink && (
                    <div className="dev-preview-row">
                      <span className="dev-label">On Part {letter}</span>
                      <LinkField
                        label="GitHub"
                        url={section.githubLink}
                        kind="github"
                      />
                    </div>
                  )}

                  <CodeField
                    label="Code"
                    value={section.code || ''}
                    onChange={(v) => patchSection(section.id, { code: v || null })}
                    fileName={section.codeFileName || ''}
                    onFileNameChange={(v) => patchSection(section.id, { codeFileName: v || null })}
                    language={section.codeLanguage || 'python'}
                    onLanguageChange={(v) => patchSection(section.id, { codeLanguage: v })}
                  />

                  <TextAreaField
                    label="Result / output"
                    value={section.output || ''}
                    onChange={(v) => patchSection(section.id, { output: v || null })}
                    placeholder="Paste the console output here."
                    rows={6}
                    hint="Shown in the terminal-style output block on the section page."
                  />
                </div>
              )
            })}

            {(draft.sections || []).length === 0 && (
              <p className="dev-empty-note">
                This experiment has no parts. Add one to attach a title, summary, video, code and
                a result.
              </p>
            )}
          </section>
        </>
      )}

      {/* Clears the flag once the toast has had its own timer run. */}
      <AddedToast show={added} onShown={() => setAdded(false)} />

      <ConfirmDialog
        open={Boolean(confirming)}
        title={confirming?.kind === 'section' ? 'Delete part' : 'Delete experiment'}
        message={confirming?.message}
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          if (confirming.kind === 'section') removeSection(confirming.sectionId)
          else {
            deleteExperiment(confirming.id)
            if (openId === confirming.id) {
              setOpenId(null)
              setDraft(null)
            }
          }
          setConfirming(null)
        }}
      />

      {original && (
        <div className="dev-card__actions" style={{ justifyContent: 'flex-start' }}>
          <Link className="btn" to={experimentPath(original.id)}>
            <Icon name="arrowRight" size={16} />
            Preview this experiment on the site
          </Link>
        </div>
      )}
    </div>
  )
}