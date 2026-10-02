import { useEffect, useState } from 'react'
import { useContent } from '../../store/ContentContext.jsx'
import { normaliseStudent } from '../../store/contentStore.js'
import { hasErrors, summarise, validateStudent } from '../../lib/validation.js'
import { useUnsavedChangesWarning } from '../../store/toast.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import PhotoPicker from './PhotoPicker.jsx'
import { TextField } from './fields.jsx'
import Icon from '../Icon.jsx'

/**
 * Student management.
 *
 * Edits exactly the five fields the ID card already renders - Name, ID Number,
 * Section, Faculty, Profession - plus the photograph. No new fields are
 * introduced, and nothing is required to be non-empty.
 *
 * The site shows one student card, so the editor also decides which student is
 * currently displayed. That keeps the student-facing page identical in
 * structure to how it behaves today.
 */
export default function StudentEditor() {
  const { students, activeStudentId, activeStudent, saveStudent, deleteStudent, selectStudent } =
    useContent()

  const [draft, setDraft] = useState(null)
  const [errors, setErrors] = useState({})
  const [confirming, setConfirming] = useState(null)
  // Snapshot taken when the editor opens, so "unsaved changes" compares against
  // what we started with rather than against the currently displayed student.
  const [baseline, setBaseline] = useState(null)

  // Open the currently displayed student when nothing is being edited.
  useEffect(() => {
    if (!draft && activeStudent) {
      setDraft({ ...activeStudent })
      setBaseline({ ...activeStudent })
    }
  }, [activeStudent, draft])

  const startNew = () => {
    const blank = normaliseStudent({
      name: '',
      idNumber: '',
      section: '',
      faculty: 'Data Science',
      profession: 'Student',
    })
    setDraft(blank)
    setBaseline(blank)
  }

  const edit = (student) => {
    setDraft({ ...student })
    setBaseline({ ...student })
  }

  /* A draft is "new" when no saved record matches its id yet. */
  const isNew = Boolean(draft && !students.some((s) => s.id === draft.id))
  const dirty = Boolean(draft && baseline && JSON.stringify(draft) !== JSON.stringify(baseline))

  useUnsavedChangesWarning(dirty, 'You have unsaved student changes.')

  /** Clears one field's error as soon as it is edited. */
  const setField = (key, value) => {
    setDraft((current) => ({ ...current, [key]: value }))
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current))
  }

  const handleSave = () => {
    const found = validateStudent(draft)
    setErrors(found)
    if (hasErrors(found)) return
    saveStudent(draft)
    setBaseline(null)
    setDraft(null)
  }

  const cancel = () => {
    setDraft(null)
    setErrors({})
  }

  return (
    <div className="dev-stack">
      {/* ---------------------------------------------- student picker */}
      <section className="dev-card">
        <div className="dev-card__head">
          <h3 className="dev-card__title">Students</h3>
          <span className="badge badge--navy">{students.length}</span>
        </div>

        {students.length === 0 ? (
          <p className="dev-empty-note">
            No students yet. Use “Add student” to create the first record.
          </p>
        ) : (
          <div className="dev-lines">
            {students.map((student) => (
              <div className="dev-line" key={student.id}>
                <button
                  type="button"
                  className="btn btn--icon"
                  onClick={() => selectStudent(student.id)}
                  aria-label={`Show ${student.name || 'this student'} on the site`}
                  aria-pressed={student.id === activeStudentId}
                  title={student.id === activeStudentId ? 'Currently displayed' : 'Show on site'}
                  style={
                    student.id === activeStudentId
                      ? { color: 'var(--mbu-red-600)', borderColor: 'var(--mbu-red-100)', background: 'var(--mbu-red-050)' }
                      : undefined
                  }
                >
                  <Icon name={student.id === activeStudentId ? 'eye' : 'user'} size={16} />
                </button>

                <span className="dev-input" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  {student.photo && (
                    <img
                      src={student.photo}
                      alt=""
                      width="22"
                      height="26"
                      style={{ width: '22px', height: '26px', objectFit: 'cover', borderRadius: '4px' }}
                    />
                  )}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {student.name || 'Unnamed student'}
                  </span>
                  <span className="mono" style={{ color: 'var(--ink-400)', fontSize: '0.75rem' }}>
                    {student.idNumber}
                  </span>
                </span>

                <button type="button" className="btn" onClick={() => edit(student)}>
                  Edit
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--icon"
                  aria-label={`Delete ${student.name || 'student'}`}
                  onClick={() =>
                    setConfirming({
                      id: student.id,
                      name: student.name || 'this student',
                      message:
                        students.length === 1
                          ? `Delete ${student.name || 'this student'}? The site will show the empty card until you add another.`
                          : `Delete ${student.name || 'this student'}? This cannot be undone.`,
                    })
                  }
                >
                  <Icon name="close" size={16} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div>
          <button type="button" className="btn btn--primary" onClick={startNew}>
            <Icon name="plus" size={16} />
            Add student
          </button>
        </div>
      </section>

      {/* ---------------------------------------------- editor */}
      {draft && (
        <section className="dev-card" aria-label="Student details">
          <div className="dev-card__head">
            <h3 className="dev-card__title">{isNew ? 'New student' : 'Edit student'}</h3>
            {dirty && <span className="dev-hint">Unsaved changes</span>}
            <div className="dev-card__actions">
              <button type="button" className="btn" onClick={cancel}>
                Cancel
              </button>
              <button type="button" className="btn btn--primary" onClick={handleSave} disabled={!dirty}>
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
              label="Name"
              value={draft.name}
              onChange={(v) => setField('name', v)}
              placeholder="Your Name"
              error={errors.name}
            />
            <TextField
              label="ID Number"
              value={draft.idNumber}
              onChange={(v) => setField('idNumber', v)}
              placeholder="Your ID"
              error={errors.idNumber}
            />
            <TextField
              label="Section"
              value={draft.section}
              onChange={(v) => setField('section', v)}
              placeholder="Your Section"
              error={errors.section}
            />
            <TextField
              label="Faculty"
              value={draft.faculty}
              onChange={(v) => setField('faculty', v)}
              placeholder="Data Science"
              error={errors.faculty}
            />
            <TextField
              label="Profession"
              value={draft.profession}
              onChange={(v) => setField('profession', v)}
              placeholder="Student"
              full
              error={errors.profession}
            />
          </div>

          <PhotoPicker
            value={draft.photo}
            onChange={(photo) => setDraft((current) => ({ ...current, photo }))}
            onRemove={() => setDraft((current) => ({ ...current, photo: null }))}
          />
        </section>
      )}

      <ConfirmDialog
        open={Boolean(confirming)}
        title="Delete student"
        message={confirming?.message}
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          deleteStudent(confirming.id)
          setConfirming(null)
          setDraft(null)
        }}
      />
    </div>
  )
}