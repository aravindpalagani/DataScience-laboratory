import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useSearchParams } from 'react-router-dom'

import ConfirmDialog from '../components/dev/ConfirmDialog.jsx'
import EmptyState from '../components/EmptyState.jsx'
import Icon from '../components/Icon.jsx'
import PlatformRecordForm from '../components/platform/PlatformRecordForm.jsx'
import { useBodyScrollLock, useFocusTrap } from '../hooks/useFocusTrap.js'
import { useTabIndicator } from '../hooks/useTabIndicator.js'
import { formatDate } from '../lib/platform.js'
import { useContent } from '../store/ContentContext.jsx'
import {
  HACKATHON_PHASES,
  SUBJECT_SECTIONS,
  isCareerExpired,
  safeUrl,
  slugify,
} from '../store/platformStore.js'

const TABS = [
  { id: 'overview', label: 'Overview', icon: 'home' },
  { id: 'subjects', label: 'Subjects', icon: 'layers' },
  { id: 'hackathons', label: 'Hackathons', icon: 'sparkles' },
  { id: 'projects', label: 'Projects', icon: 'grid' },
  { id: 'paths', label: 'Skill Learn', icon: 'book' },
  { id: 'careers', label: 'Careers', icon: 'briefcase' },
  { id: 'registrations', label: 'Registrations', icon: 'inbox' },
]

const SECTION_MANAGED = SUBJECT_SECTIONS

/*
 * Experiments, modules and projects have dedicated collections and editors.
 * Tools, resources and lab are entries owned by the subject's content block.
 */
const DEDICATED_SECTIONS = new Set(['experiments', 'modules', 'projects'])

function statusBadge(published) {
  return published ? (
    <span className="badge badge--success">Published</span>
  ) : (
    <span className="badge badge--gold">Draft</span>
  )
}

/**
 * Developer Mode.
 *
 * A single administration page over the same content document the public site
 * reads. It is not a second store: every save goes through ContentContext, the
 * same commit path and the same /api/content write as the original editors.
 *
 * The page opens directly. Developer Mode has no PIN, password or token gate:
 * every save goes through ContentContext, the same commit path and the same
 * /api/content write as the original editors. The server keeps the service-role
 * key and validates every request.
 */
export default function DeveloperModePage() {
  const content = useContent()
  const {
    canEdit,
    subjects,
    hackathons,
    showcaseProjects,
    learningPaths,
    careers,
    publishedSubjects,
    publishedHackathons,
    publishedProjects,
    publishedLearningPaths,
    publishedCareers,
    getSubjectById,
    getSubjectCounts,
    saveSubject,
    deleteSubject,
    saveHackathon,
    deleteHackathon,
    beginHackathonDraft,
    saveProject,
    deleteProject,
    beginProjectDraft,
    saveLearningPath,
    deleteLearningPath,
    beginLearningPathDraft,
    saveCareer,
    deleteCareer,
    beginCareerDraft,
    saveSubjectEntry,
    deleteSubjectEntry,
    beginSubjectEntryDraft,
    storage,
    requestExperimentsManager,
    requestModulesManager,
  } = content

  const [searchParams, setSearchParams] = useSearchParams()
  const tab = TABS.some((entry) => entry.id === searchParams.get('tab'))
    ? searchParams.get('tab')
    : 'overview'

  const selectedSubjectId = searchParams.get('subject') || ''
  const selectedSectionId = SECTION_MANAGED.some((section) => section.id === searchParams.get('section'))
    ? searchParams.get('section')
    : 'experiments'
  const selectedSubject = selectedSubjectId ? getSubjectById(selectedSubjectId) : null

  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [toastMessage, setToastMessage] = useState('')

  const setTab = useCallback(
    (next) => {
      const params = new URLSearchParams(searchParams)
      params.set('tab', next)
      if (next !== 'subjects') {
        params.delete('subject')
        params.delete('section')
      }
      setSearchParams(params, { replace: true })
      setQuery('')
      setToastMessage('')
    },
    [searchParams, setSearchParams],
  )

  const selectSubject = useCallback(
    (subjectId, sectionId = 'experiments') => {
      const params = new URLSearchParams(searchParams)
      params.set('tab', 'subjects')
      if (subjectId) {
        params.set('subject', subjectId)
        params.set('section', sectionId)
      } else {
        params.delete('subject')
        params.delete('section')
      }
      setSearchParams(params, { replace: true })
      setQuery('')
    },
    [searchParams, setSearchParams],
  )

  const counts = {
    subjects: `${publishedSubjects.length}/${subjects.length}`,
    hackathons: `${publishedHackathons.length}/${hackathons.length}`,
    projects: `${publishedProjects.length}/${showcaseProjects.length}`,
    paths: `${publishedLearningPaths.length}/${learningPaths.length}`,
    careers: `${publishedCareers.length}/${careers.length}`,
  }

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const match = (...fields) =>
      !needle ||
      fields
        .filter(Boolean)
        .map((value) => (Array.isArray(value) ? value.join(' ') : String(value)))
        .join(' ')
        .toLowerCase()
        .includes(needle)

    return {
      subjects: subjects.filter((row) => match(row.name, row.code, row.tagline)),
      hackathons: hackathons.filter((row) => match(row.title, row.theme, row.phase)),
      projects: showcaseProjects.filter((row) =>
        match(row.title, row.category, row.summary, row.technologies),
      ),
      paths: learningPaths.filter((row) => match(row.title, row.level, row.summary)),
      careers: careers.filter((row) => match(row.title, row.company, row.location, row.skills)),
    }
  }, [query, subjects, hackathons, showcaseProjects, learningPaths, careers])

  const startNew = (kind) => {
    const drafts = {
      hackathon: beginHackathonDraft,
      project: beginProjectDraft,
      path: beginLearningPathDraft,
      career: beginCareerDraft,
    }
    const draft = kind === 'subject'
      ? {
          id: '',
          name: '',
          shortName: '',
          code: '',
          tagline: '',
          description: '',
          icon: 'layers',
          accent: 'navy',
          order: subjects.length + 1,
          core: false,
          published: false,
          highlights: [],
          content: { experiments: [], modules: [], tools: [], resources: [], lab: [] },
          /*
           * A new subject starts with six real, empty sections. The flag keeps
           * any future section defaults from appearing in a subject that was
           * created deliberately empty.
           */
          contentSeeded: true,
        }
      : drafts[kind]?.()
    if (draft) setEditing({ kind, value: draft, isNew: true })
  }

  const saveRecord = async (kind, draft) => {
    if (kind === 'subject') {
      const id = slugify(draft.id || draft.name, 'subject')
      return saveSubject({ ...draft, id, name: draft.name, shortName: draft.shortName || draft.name })
    }
    if (kind === 'hackathon') return saveHackathon(draft)
    if (kind === 'project') return saveProject(draft)
    if (kind === 'path') return saveLearningPath(draft)
    if (kind === 'career') return saveCareer(draft)
    return { ok: false, message: 'Unknown record type.' }
  }

  const confirmDelete = async () => {
    if (!deleting) return
    const { kind, id } = deleting
    setDeleting(null)
    if (kind === 'subject') await deleteSubject(id)
    if (kind === 'hackathon') await deleteHackathon(id)
    if (kind === 'project') await deleteProject(id)
    if (kind === 'path') await deleteLearningPath(id)
    if (kind === 'career') await deleteCareer(id)
    if (kind === 'entry') await deleteSubjectEntry(deleting.subjectId, deleting.sectionId, id)
    setToastMessage('Deleted. The change is saved to the shared content document.')
  }

  return (
    <>
      <h1 className="visually-hidden">Developer Mode dashboard</h1>

      <nav className="admin-tabs" aria-label="Developer Mode sections">
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            className={`admin-tab${tab === entry.id ? ' is-active' : ''}`}
            aria-current={tab === entry.id ? 'page' : undefined}
            onClick={() => setTab(entry.id)}
          >
            <Icon name={entry.icon} size={15} />
            {entry.label}
            {counts[entry.id] && <span className="admin-tab__count">{counts[entry.id]}</span>}
          </button>
        ))}
      </nav>

      {toastMessage && (
        <p className="admin-note" role="status">
          <Icon name="checkCircle" size={16} />
          {toastMessage}
        </p>
      )}

      {tab === 'overview' && (
        <OverviewTab
          content={content}
          counts={counts}
          onTab={setTab}
          onExperiments={requestExperimentsManager}
          onModules={requestModulesManager}
        />
      )}

      {tab !== 'overview' && tab !== 'registrations' && (
        <div className="admin-toolbar">
          <label className="admin-search">
            <span className="visually-hidden">Search {tab}</span>
            <Icon name="search" size={16} />
            <input
              className="dev-input"
              type="search"
              value={query}
              placeholder={`Search ${TABS.find((entry) => entry.id === tab)?.label.toLowerCase()}`}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          {query && (
            <button type="button" className="btn btn--link" onClick={() => setQuery('')}>
              Clear search
            </button>
          )}
          <span className="admin-toolbar__count">
            {filtered[tab]?.length ?? 0} of {tab === 'subjects' ? subjects.length : tab === 'paths' ? learningPaths.length : tab === 'projects' ? showcaseProjects.length : tab === 'careers' ? careers.length : hackathons.length}
          </span>
          {tab !== 'subjects' && (
            <button type="button" className="btn btn--primary" onClick={() => startNew({
              hackathons: 'hackathon',
              projects: 'project',
              paths: 'path',
              careers: 'career',
            }[tab])}>
              <Icon name="plus" size={15} />
              New {({ hackathons: 'hackathon', projects: 'project', paths: 'path', careers: 'career' })[tab]}
            </button>
          )}
          {tab === 'subjects' && (
            <button type="button" className="btn btn--primary" onClick={() => startNew('subject')}>
              <Icon name="plus" size={15} />
              New subject
            </button>
          )}
        </div>
      )}

      {tab === 'subjects' && (
        <>
          <RecordList
            empty={
              <EmptyState
                icon="layers"
                title="No subjects yet"
                text="Create a subject to give it its own experiments, modules, tools, resources and lab."
                action={
                  <button type="button" className="btn btn--primary" onClick={() => startNew('subject')}>
                    Create the first subject
                  </button>
                }
              />
            }
            rows={filtered.subjects.map((subject) => ({
              id: subject.id,
              title: subject.name,
              meta: `${subject.code || 'Subject'} · ${subject.tagline || 'No tagline'}`,
              badges: (
                <>
                  {statusBadge(subject.published)}
                  {subject.core && <span className="chip">Core subject</span>}
                </>
              ),
              actions: (
                <>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setEditing({ kind: 'subject', value: subject, isNew: false })}
                  >
                    <Icon name="fileText" size={14} />
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => selectSubject(subject.id, 'experiments')}
                  >
                    <Icon name="layers" size={14} />
                    Sections
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    disabled={subject.core}
                    title={
                      subject.core
                        ? 'The core subject cannot be deleted; the legacy laboratory routes depend on it.'
                        : undefined
                    }
                    onClick={() =>
                      setDeleting({
                        kind: 'subject',
                        id: subject.id,
                        label: subject.name,
                        message:
                          'Deleting this subject removes its own section content. Its projects are managed separately.',
                      })
                    }
                  >
                    <Icon name="trash" size={14} />
                    Delete
                  </button>
                </>
              ),
            }))}
          />

          {selectedSubject && (
            <SubjectSectionsManager
              subject={selectedSubject}
              sectionId={selectedSectionId}
              counts={getSubjectCounts(selectedSubject.id, { includeDrafts: true })}
              onSection={(sectionId) => selectSubject(selectedSubject.id, sectionId)}
              onNewEntry={(sectionId) =>
                setEditing({
                  kind: 'entry',
                  isNew: true,
                  subjectId: selectedSubject.id,
                  sectionId,
                  value: beginSubjectEntryDraft(),
                })
              }
              onEditEntry={(entry, sectionId) =>
                setEditing({
                  kind: 'entry',
                  isNew: false,
                  subjectId: selectedSubject.id,
                  sectionId,
                  value: entry,
                })
              }
              onDeleteEntry={(entry, sectionId) =>
                setDeleting({
                  kind: 'entry',
                  id: entry.id,
                  subjectId: selectedSubject.id,
                  sectionId,
                  label: entry.title,
                  message: 'This entry will be removed from this subject section.',
                })
              }
              onExperiments={() => requestExperimentsManager(selectedSubject.id)}
              onModules={() => requestModulesManager(selectedSubject.id)}
              onOpenProjects={() => setTab('projects')}
            />
          )}
        </>
      )}

      {tab === 'hackathons' && (
        <RecordList
          empty={
            <EmptyState
              icon="sparkles"
              title="No hackathons yet"
              text="Create an event, add its problem statements and publish it when the details are confirmed."
              action={
                <button type="button" className="btn btn--primary" onClick={() => startNew('hackathon')}>
                  Create the first hackathon
                </button>
              }
            />
          }
          rows={filtered.hackathons.map((event) => ({
            id: event.id,
            title: event.title,
            meta: `${HACKATHON_PHASES.find((entry) => entry.value === event.phase)?.label} · ${
              event.startDate ? formatDate(event.startDate) : 'Dates to be announced'
            } · ${event.problemStatements.length} problem statements`,
            badges: (
              <>
                {statusBadge(event.published)}
                {event.registrationEnabled ? (
                  <span className="badge badge--navy">Registration open</span>
                ) : (
                  <span className="chip">Registration closed</span>
                )}
              </>
            ),
            actions: (
              <>
                {event.published && (
                  <Link className="btn" to={`/hackathon/${event.id}`}>
                    <Icon name="eye" size={14} />
                    View
                  </Link>
                )}
                <button
                  type="button"
                  className="btn"
                  onClick={() => setEditing({ kind: 'hackathon', value: event, isNew: false })}
                >
                  <Icon name="fileText" size={14} />
                  Edit
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() =>
                    setDeleting({
                      kind: 'hackathon',
                      id: event.id,
                      label: event.title,
                      message:
                        'Deleting the event removes it from the public portal. Registration records already collected are kept for the organisers.',
                    })
                  }
                >
                  <Icon name="trash" size={14} />
                  Delete
                </button>
              </>
            ),
          }))}
        />
      )}

      {tab === 'projects' && (
        <RecordList
          empty={
            <EmptyState
              icon="grid"
              title="No projects yet"
              text="Publish real student work here. The existing SkyCast project is already seeded into this collection."
              action={
                <button type="button" className="btn btn--primary" onClick={() => startNew('project')}>
                  Create the first project
                </button>
              }
            />
          }
          rows={filtered.projects.map((project) => ({
            id: project.id,
            title: project.title,
            meta: `${getSubjectById(project.subjectId)?.shortName || 'Subject'} · ${
              project.category
            } · ${project.year || 'Year not set'}`,
            badges: (
              <>
                {statusBadge(project.published)}
                {project.featured && <span className="badge badge--gold">Featured</span>}
                <span className="chip">{project.technologies.length} technologies</span>
              </>
            ),
            actions: (
              <>
                {project.published && (
                  <Link className="btn" to={`/projects/${project.id}`}>
                    <Icon name="eye" size={14} />
                    View
                  </Link>
                )}
                <button
                  type="button"
                  className="btn"
                  onClick={() => setEditing({ kind: 'project', value: project, isNew: false })}
                >
                  <Icon name="fileText" size={14} />
                  Edit
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() =>
                    setDeleting({
                      kind: 'project',
                      id: project.id,
                      label: project.title,
                      message: 'This project will be removed from the gallery and from any subject page.',
                    })
                  }
                >
                  <Icon name="trash" size={14} />
                  Delete
                </button>
              </>
            ),
          }))}
        />
      )}

      {tab === 'paths' && (
        <RecordList
          empty={
            <EmptyState
              icon="book"
              title="No learning paths yet"
              text="Build a path from real lessons, documentation and laboratory practice. Progress is not tracked because there is no learner sign-in."
              action={
                <button type="button" className="btn btn--primary" onClick={() => startNew('path')}>
                  Create the first path
                </button>
              }
            />
          }
          rows={filtered.paths.map((path) => ({
            id: path.id,
            title: path.title,
            meta: `${path.level} · ${path.steps.length} steps · ${path.duration || 'Duration not set'}`,
            badges: (
              <>
                {statusBadge(path.published)}
                {path.featured && <span className="badge badge--gold">Featured</span>}
              </>
            ),
            actions: (
              <>
                {path.published && (
                  <Link className="btn" to={`/skill-learn/${path.id}`}>
                    <Icon name="eye" size={14} />
                    View
                  </Link>
                )}
                <button
                  type="button"
                  className="btn"
                  onClick={() => setEditing({ kind: 'path', value: path, isNew: false })}
                >
                  <Icon name="fileText" size={14} />
                  Edit
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() =>
                    setDeleting({
                      kind: 'path',
                      id: path.id,
                      label: path.title,
                      message: 'The path and its step outline will be removed.',
                    })
                  }
                >
                  <Icon name="trash" size={14} />
                  Delete
                </button>
              </>
            ),
          }))}
        />
      )}

      {tab === 'careers' && (
        <RecordList
          empty={
            <EmptyState
              icon="briefcase"
              title="No careers yet"
              text="Publish only verified internships and jobs with an official application link."
              action={
                <button type="button" className="btn btn--primary" onClick={() => startNew('career')}>
                  Add the first opportunity
                </button>
              }
            />
          }
          rows={filtered.careers.map((career) => ({
            id: career.id,
            title: `${career.title} — ${career.company}`,
            meta: `${career.type} · ${career.location} · ${career.workMode} · ${
              career.deadline ? `Deadline ${formatDate(career.deadline)}` : 'No deadline'
            }`,
            badges: (
              <>
                {statusBadge(career.published)}
                {isCareerExpired(career) && <span className="badge badge--red">Expired</span>}
              </>
            ),
            actions: (
              <>
                {career.published && (
                  <Link className="btn" to={`/careers/${career.id}`}>
                    <Icon name="eye" size={14} />
                    View
                  </Link>
                )}
                <button
                  type="button"
                  className="btn"
                  onClick={() => setEditing({ kind: 'career', value: career, isNew: false })}
                >
                  <Icon name="fileText" size={14} />
                  Edit
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() =>
                    setDeleting({
                      kind: 'career',
                      id: career.id,
                      label: `${career.title} at ${career.company}`,
                      message: 'The listing will be removed from the careers portal.',
                    })
                  }
                >
                  <Icon name="trash" size={14} />
                  Delete
                </button>
              </>
            ),
          }))}
        />
      )}

      {tab === 'registrations' && <RegistrationsTab />}

      {editing && (
        <RecordEditorDialog
          editing={editing}
          subjects={subjects}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            setEditing(null)
            setToastMessage(message)
          }}
          onSave={(kind, draft) => saveRecord(kind, draft)}
          onSaveEntry={(draft) =>
            saveSubjectEntry(editing.subjectId, editing.sectionId, draft)
          }
        />
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title={deleting?.kind === 'entry' ? 'Delete this entry?' : 'Delete this record?'}
        message={
          deleting
            ? `“${deleting.label}” will be permanently removed. ${deleting.message || ''} This cannot be undone.`
            : ''
        }
        confirmLabel="Delete"
        onCancel={() => setDeleting(null)}
        onConfirm={confirmDelete}
      />
    </>
  )
}

/* ------------------------------------------------------------------ list */

function RecordList({ rows, empty }) {
  if (!rows.length) return empty

  return (
    <div className="admin-list">
      {rows.map((row) => (
        <article className="admin-row" key={row.id}>
          <div className="admin-row__main">
            <h2 className="admin-row__title">{row.title}</h2>
            <p className="admin-row__meta">{row.meta}</p>
          </div>
          <div className="admin-row__badges">{row.badges}</div>
          <div className="admin-row__actions">{row.actions}</div>
        </article>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------- overview */

function OverviewTab({ content, counts, onTab, onExperiments, onModules }) {
  const {
    experiments,
    modules,
    sync,
    retrySync,
    storage,
    migrationPending,
    runMigration,
    status,
  } = content

  return (
    <>
      <div className="admin-stats">
        {[
          { label: 'Experiments', value: experiments.length, tab: 'subjects' },
          { label: 'Modules', value: modules.length, tab: 'subjects' },
          { label: 'Subjects', value: counts.subjects, tab: 'subjects' },
          { label: 'Hackathons', value: counts.hackathons, tab: 'hackathons' },
          { label: 'Projects', value: counts.projects, tab: 'projects' },
          { label: 'Learning paths', value: counts.paths, tab: 'paths' },
          { label: 'Careers', value: counts.careers, tab: 'careers' },
        ].map((stat) => (
          <button
            type="button"
            className="admin-stat"
            key={stat.label}
            onClick={() => onTab(stat.tab)}
          >
            <span className="admin-stat__value">{stat.value}</span>
            <span className="admin-stat__label">{stat.label}</span>
          </button>
        ))}
      </div>

      <div className="admin-grid">
        <section className="admin-panel">
          <h2 className="admin-panel__title">Original laboratory editors</h2>
          <p className="admin-panel__text">
            The experiment catalogue, modules, student card and site copy keep their
            existing editors. Those editors still write through the same content
            document.
          </p>
          <div className="admin-panel__actions">
            <button type="button" className="btn" onClick={onExperiments}>
              <Icon name="flask" size={15} />
              Manage experiments
            </button>
            <button type="button" className="btn" onClick={onModules}>
              <Icon name="layers" size={15} />
              Manage modules
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => onTab('subjects')}
            >
              <Icon name="book" size={15} />
              Subject content
            </button>
          </div>
        </section>

        <section className="admin-panel">
          <h2 className="admin-panel__title">Content store</h2>
          <dl className="admin-facts">
            <div>
              <dt>Supabase</dt>
              <dd>{content.supabaseReady ? (sync.error ? 'Connection error' : 'Connected') : 'Not configured'}</dd>
            </div>
            <div>
              <dt>Last write</dt>
              <dd>{sync.updatedAt ? new Date(sync.updatedAt).toLocaleString() : 'None this session'}</dd>
            </div>
            <div>
              <dt>Document size</dt>
              <dd>{Math.round(storage.bytes / 1024)} KB of {Math.round(storage.budget / 1024)} KB</dd>
            </div>
            <div>
              <dt>Developer Mode</dt>
              <dd>Open · no PIN or account gate</dd>
            </div>
          </dl>
          {sync.error && (
            <p className="admin-note admin-note--error" role="alert">
              <Icon name="alert" size={16} />
              {sync.error}
              <button type="button" className="btn btn--link" onClick={retrySync}>
                Retry
              </button>
            </p>
          )}
          {status?.type === 'error' && (
            <p className="admin-note admin-note--error" role="alert">
              <Icon name="alert" size={16} />
              {status.message}
            </p>
          )}
          {migrationPending && (
            <div className="admin-note">
              <Icon name="info" size={16} />
              Local content has not been migrated to the shared document.
              <button type="button" className="btn btn--link" onClick={runMigration}>
                Migrate now
              </button>
            </div>
          )}
        </section>
      </div>
    </>
  )
}

/* ------------------------------------------------------ subject sections */

function SubjectSectionsManager({
  subject,
  sectionId,
  counts,
  onSection,
  onNewEntry,
  onEditEntry,
  onDeleteEntry,
  onExperiments,
  onModules,
  onOpenProjects,
}) {
  const section = SECTION_MANAGED.find((entry) => entry.id === sectionId) || SECTION_MANAGED[0]
  const dedicated = DEDICATED_SECTIONS.has(section.id)
  const entries = dedicated ? [] : subject.content?.[section.id] || []
  const [tabsRef, tabIndicatorRef] = useTabIndicator(section.id)

  return (
    <section className="admin-section-manager" aria-labelledby="section-manager-title">
      <div className="admin-section-manager__head">
        <div>
          <span className="eyebrow">Subject content</span>
          <h2 className="admin-section-manager__title" id="section-manager-title">
            {subject.name}
          </h2>
          <p className="admin-section-manager__text">
            Every section belongs to this subject. Experiments and modules use the laboratory
            editors, projects are shared with the Projects tab, and tools, resources and lab are
            entries owned here. Nothing is copied from another subject.
          </p>
        </div>
        {!dedicated && (
          <button type="button" className="btn btn--primary" onClick={() => onNewEntry(section.id)}>
            <Icon name="plus" size={15} />
            Add to {section.label}
          </button>
        )}
      </div>

      <div className="admin-section-tabs" role="tablist" aria-label="Subject sections" ref={tabsRef}>
        <span className="tab-indicator tab-indicator--section" aria-hidden="true" ref={tabIndicatorRef} />
        {SECTION_MANAGED.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={section.id === entry.id}
            className={`admin-section-tab${section.id === entry.id ? ' is-active' : ''}`}
            onClick={() => onSection(entry.id)}
          >
            <Icon name={entry.icon} size={14} />
            {entry.label}
            <span className="admin-section-tab__count">{counts?.[entry.id] ?? 0}</span>
          </button>
        ))}
      </div>

      {dedicated ? (
        <div className="admin-core-actions">
          <p className="admin-panel__text">
            {section.id === 'experiments' &&
              `Experiments for ${subject.name} are records in the shared experiment catalogue. The editor shows this subject's experiments only, and every new experiment is saved to this subject.`}
            {section.id === 'modules' &&
              `Modules for ${subject.name} are records in the shared module library. The editor shows this subject's modules only, and every new module is saved to this subject.`}
            {section.id === 'projects' &&
              'Projects are shared with the Projects tab. Each project carries its subject, so a project added here can appear on this subject page and nowhere else.'}
          </p>
          <div className="admin-panel__actions">
            {section.id === 'experiments' && (
              <button type="button" className="btn" onClick={onExperiments}>
                <Icon name="flask" size={15} />
                Experiments editor
              </button>
            )}
            {section.id === 'modules' && (
              <button type="button" className="btn" onClick={onModules}>
                <Icon name="layers" size={15} />
                Modules editor
              </button>
            )}
            {section.id === 'projects' && (
              <button type="button" className="btn" onClick={onOpenProjects}>
                <Icon name="grid" size={15} />
                Projects
              </button>
            )}
          </div>
        </div>
      ) : entries.length === 0 ? (
        <EmptyState
          compact
          icon={section.icon}
          title={`${subject.name} has no ${section.label.toLowerCase()} yet`}
          text="Nothing is shown publicly for this section until a real entry is added and the subject is published."
          action={
            <button type="button" className="btn" onClick={() => onNewEntry(section.id)}>
              <Icon name="plus" size={14} />
              Add the first entry
            </button>
          }
        />
      ) : (
        <div className="admin-sublist">
          {entries.map((entry) => (
            <article className="admin-subrow" key={entry.id}>
              <div>
                <h3 className="admin-subrow__title">{entry.title}</h3>
                <p className="admin-subrow__meta">
                  {[entry.level, entry.duration, entry.meta, entry.type].filter(Boolean).join(' · ') ||
                    'No extra metadata'}
                </p>
              </div>
              <div className="admin-row__actions">
                {entry.url && safeUrl(entry.url) && (
                  <a className="btn btn--ghost" href={entry.url} target="_blank" rel="noopener noreferrer">
                    <Icon name="externalLink" size={14} />
                    Open
                  </a>
                )}
                <button type="button" className="btn" onClick={() => onEditEntry(entry, section.id)}>
                  <Icon name="fileText" size={14} />
                  Edit
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => onDeleteEntry(entry, section.id)}
                >
                  <Icon name="trash" size={14} />
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

/* -------------------------------------------------------------- editors */

const KIND_TITLES = {
  subject: 'subject',
  hackathon: 'hackathon',
  project: 'project',
  path: 'learning path',
  career: 'opportunity',
  entry: 'subject entry',
}

function validate(kind, draft) {
  if (kind === 'subject') {
    if (!String(draft.name || '').trim()) return 'A subject name is required.'
  } else if (kind === 'career') {
    if (!String(draft.title || '').trim()) return 'A role title is required.'
    if (!String(draft.company || '').trim()) return 'A company name is required.'
  } else if (!String(draft.title || '').trim()) {
    return `A ${KIND_TITLES[kind] || 'record'} title is required.`
  }

  const links = {
    subject: [],
    hackathon: ['submissionUrl'],
    project: ['githubUrl', 'demoUrl', 'imageUrl'],
    path: ['steps'],
    career: ['applyUrl', 'companyUrl'],
    entry: ['url'],
  }[kind] || []

  for (const key of links) {
    if (key === 'steps') {
      for (const [index, step] of (draft.steps || []).entries()) {
        if (step.url && !safeUrl(step.url)) {
          return `Step ${index + 1} has an invalid link. Use https://… or a path starting with /.`
        }
      }
      continue
    }
    if (draft[key] && !safeUrl(draft[key])) {
      return 'Links must start with https://, http://, mailto:, or a site path starting with /.'
    }
  }

  if (kind === 'hackathon' && draft.startDate && draft.endDate && draft.endDate < draft.startDate) {
    return 'The end date cannot be before the start date.'
  }

  return ''
}

function RecordEditorDialog({ editing, subjects, onClose, onSaved, onSave, onSaveEntry }) {
  const { kind, value, isNew } = editing
  const [draft, setDraft] = useState(value)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [showPreview, setShowPreview] = useState(true)
  const sheetRef = useRef(null)

  useFocusTrap(true, sheetRef, onClose)
  useBodyScrollLock(true)

  const submit = async (event) => {
    event.preventDefault()
    const problem = validate(kind, draft)
    if (problem) {
      setError(problem)
      return
    }
    setSaving(true)
    setError('')
    const result = kind === 'entry' ? await onSaveEntry(draft) : await onSave(kind, draft)
    setSaving(false)
    if (!result?.ok) {
      setError(result?.message || 'The record could not be saved.')
      return
    }
    onSaved(`${KIND_TITLES[kind] || 'Record'} saved to the shared content document.`)
  }

  return createPortal(
    <div className="admin-modal">
      <div className="admin-modal__scrim" onClick={onClose} aria-hidden="true" />
      <div
        ref={sheetRef}
        className="admin-modal__sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-editor-title"
      >
        <header className="admin-modal__head">
          <div>
            <span className="badge badge--red">Developer Mode</span>
            <h2 className="admin-modal__title" id="admin-editor-title">
              {isNew ? 'New' : 'Edit'} {KIND_TITLES[kind]}
            </h2>
          </div>
          <button type="button" className="btn btn--ghost btn--icon" onClick={onClose} aria-label="Close editor">
            <Icon name="close" size={18} />
          </button>
        </header>

        <div className="admin-modal__body">
          <form id="admin-record-form" className="admin-modal__form" onSubmit={submit} noValidate>
            <PlatformRecordForm
              kind={kind}
              value={draft}
              onChange={(next) => {
                setDraft(next)
                setError('')
              }}
              subjects={subjects}
              isNew={isNew}
            />

            {error && (
              <p className="admin-note admin-note--error" role="alert">
                <Icon name="alert" size={16} />
                {error}
              </p>
            )}
          </form>

          <aside className="admin-preview" aria-label="Record preview">
            <div className="admin-preview__head">
              <span className="eyebrow">Preview</span>
              <button
                type="button"
                className="btn btn--link"
                onClick={() => setShowPreview((current) => !current)}
              >
                {showPreview ? 'Hide' : 'Show'}
              </button>
            </div>
            {showPreview && <RecordPreview kind={kind} value={draft} />}
          </aside>
        </div>

        <footer className="admin-modal__foot">
          <button type="button" className="btn" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button
            type="submit"
            form="admin-record-form"
            className="btn btn--primary"
            disabled={saving}
          >
            {saving
              ? 'Saving…'
              : kind === 'entry'
                ? 'Save entry'
                : draft.published
                  ? 'Save and publish'
                  : 'Save draft'}
            {!saving && <Icon name="check" size={15} />}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  )
}

function RecordPreview({ kind, value }) {
  if (kind === 'subject') {
    return (
      <article className={`subject-card subject-card--${value.accent || 'navy'} admin-preview__card`}>
        <div className="subject-card__head">
          <span className="subject-card__mark">
            <Icon name={value.icon || 'layers'} size={22} />
          </span>
          <span className="subject-card__code">{value.code || 'CODE'}</span>
        </div>
        <h3 className="subject-card__title">{value.name || 'Subject name'}</h3>
        <p className="subject-card__tagline">{value.tagline || 'Tagline appears here.'}</p>
        {statusBadge(value.published !== false)}
      </article>
    )
  }

  if (kind === 'hackathon') {
    return (
      <article className="admin-preview__card">
        <span className={`hackathon-phase hackathon-phase--${value.phase}`}>
          {HACKATHON_PHASES.find((entry) => entry.value === value.phase)?.label}
        </span>
        <h3 className="admin-preview__title">{value.title || 'Event title'}</h3>
        <p className="admin-preview__text">{value.summary || 'Event summary appears here.'}</p>
        <p className="admin-preview__meta">
          {value.startDate ? formatDate(value.startDate) : 'Start date not set'}
          {value.mode ? ` · ${value.mode}` : ''}
        </p>
        <p className="admin-preview__meta">
          {value.problemStatements?.length || 0} problem statements ·{' '}
          {value.registrationEnabled ? 'Registration open' : 'Registration closed'}
        </p>
      </article>
    )
  }

  if (kind === 'project') {
    return (
      <article className="admin-preview__card">
        {value.imageUrl && safeUrl(value.imageUrl) && (
          <img className="admin-preview__image" src={value.imageUrl} alt="" />
        )}
        <h3 className="admin-preview__title">{value.title || 'Project title'}</h3>
        <p className="admin-preview__text">{value.summary || 'Project summary appears here.'}</p>
        <div className="chip-row">
          {(value.technologies || []).slice(0, 4).map((technology) => (
            <span className="chip" key={technology}>
              {technology}
            </span>
          ))}
        </div>
      </article>
    )
  }

  if (kind === 'path') {
    return (
      <article className="admin-preview__card">
        <span className={`level-badge level-badge--${value.level}`}>{value.level}</span>
        <h3 className="admin-preview__title">{value.title || 'Path title'}</h3>
        <p className="admin-preview__text">{value.summary || 'Path summary appears here.'}</p>
        <p className="admin-preview__meta">
          {value.steps?.length || 0} steps
          {value.duration ? ` · ${value.duration}` : ''}
        </p>
      </article>
    )
  }

  if (kind === 'career') {
    return (
      <article className="admin-preview__card">
        <span className="chip">{value.type}</span>
        <h3 className="admin-preview__title">{value.title || 'Role title'}</h3>
        <p className="admin-preview__meta">{value.company || 'Company name'}</p>
        <p className="admin-preview__text">{value.eligibility || 'Eligibility appears here.'}</p>
        <p className="admin-preview__meta">
          {value.deadline ? `Apply by ${formatDate(value.deadline)}` : 'No deadline set'}
        </p>
      </article>
    )
  }

  return (
    <article className="admin-preview__card">
      <h3 className="admin-preview__title">{value.title || 'Entry title'}</h3>
      <p className="admin-preview__text">{value.description || 'Description appears here.'}</p>
      <p className="admin-preview__meta">{value.url || 'No link'}</p>
    </article>
  )
}

/* --------------------------------------------------------- registrations */

function RegistrationsTab() {
  const [state, setState] = useState({ loading: true, rows: [], error: '', private: false })
  const [query, setQuery] = useState('')

  const load = useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: '', private: false }))
    try {
      const response = await fetch('/api/hackathon-registration', {
        headers: { accept: 'application/json' },
        cache: 'no-store',
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok || !payload?.ok) {
        setState({
          loading: false,
          rows: [],
          error: payload?.message || 'Registrations could not be read.',
          private: payload?.error === 'registrations_private',
        })
        return
      }
      setState({ loading: false, rows: payload.registrations || [], error: '', private: false })
    } catch {
      setState({
        loading: false,
        rows: [],
        error: 'The registration service could not be reached.',
        private: false,
      })
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return state.rows
    return state.rows.filter((row) =>
      [row.team_name, row.leader_name, row.email, row.college, row.hackathon_title]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(needle),
    )
  }, [state.rows, query])

  const downloadCsv = () => {
    const header = [
      'Hackathon',
      'Team',
      'Leader',
      'Email',
      'Phone',
      'College',
      'Members',
      'Problem statement',
      'Registered at',
    ]
    const escape = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`
    const lines = [header.map(escape).join(',')]
    for (const row of rows) {
      lines.push(
        [
          row.hackathon_title,
          row.team_name,
          row.leader_name,
          row.email,
          row.phone,
          row.college,
          Array.isArray(row.members) ? row.members.join('; ') : row.members,
          row.problem_statement,
          row.created_at,
        ]
          .map(escape)
          .join(','),
      )
    }
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'hackathon-registrations.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section className="admin-registrations" aria-labelledby="registrations-title">
      <div className="admin-toolbar">
        <label className="admin-search">
          <span className="visually-hidden">Search registrations</span>
          <Icon name="search" size={16} />
          <input
            className="dev-input"
            type="search"
            value={query}
            placeholder="Search team, leader, college or event"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <span className="admin-toolbar__count">{rows.length} registrations</span>
        <button type="button" className="btn" onClick={load} disabled={state.loading}>
          <Icon name="refresh" size={15} />
          {state.loading ? 'Loading…' : 'Refresh'}
        </button>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={downloadCsv}
          disabled={!rows.length}
        >
          <Icon name="fileText" size={15} />
          Export CSV
        </button>
      </div>

      {state.error ? (
        <div className={`admin-note${state.private ? '' : ' admin-note--error'}`} role="alert">
          <Icon name={state.private ? 'info' : 'alert'} size={16} />
          <span>
            {state.error}
            {state.private && (
              <>
                {' '}
                Developer Mode has no sign-in, so the deployed site cannot prove a
                visitor is an organiser. Private records stay in Supabase and are
                exported from there; the public form never reads them back.
              </>
            )}
          </span>
        </div>
      ) : state.loading ? (
        <div className="skeleton" style={{ height: 220, borderRadius: 'var(--r-lg)' }} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="inbox"
          title="No registrations yet"
          text="Teams that register for a published hackathon appear here on the local development server. The deployed site never exposes registration records."
        />
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <caption className="visually-hidden">Hackathon registrations</caption>
            <thead>
              <tr>
                <th scope="col">Team</th>
                <th scope="col">Leader</th>
                <th scope="col">Event</th>
                <th scope="col">College</th>
                <th scope="col">Problem</th>
                <th scope="col">Registered</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>{row.team_name}</strong>
                    {Array.isArray(row.members) && row.members.length > 0 && (
                      <span className="admin-table__sub">{row.members.join(', ')}</span>
                    )}
                  </td>
                  <td>
                    {row.leader_name}
                    <span className="admin-table__sub">{row.email}</span>
                    {row.phone && <span className="admin-table__sub">{row.phone}</span>}
                  </td>
                  <td>{row.hackathon_title}</td>
                  <td>{row.college}</td>
                  <td>{row.problem_statement || '—'}</td>
                  <td>{formatDate(String(row.created_at || '').slice(0, 10))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="admin-note">
        <Icon name="info" size={16} />
        Registration records are personal data. They are stored outside the public
        content document and are only returned to an authenticated Developer Mode session.
      </p>
    </section>
  )
}
