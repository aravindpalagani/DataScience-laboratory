import { STUDENT_FIELDS } from '../config/site.js'
import { useActiveStudent, useContent } from '../store/ContentContext.jsx'
import ContextMenu from './ContextMenu.jsx'
import LinkField from './LinkField.jsx'
import Icon from './Icon.jsx'

/**
 * Student identification card.
 *
 * Layout follows the brief exactly: photo placeholder at the top centre, then
 * Name, ID Number, Section, Faculty and Profession in that order. Renders in
 * the hero's right-hand column on desktop and stacks below the hero copy on
 * smaller screens - the markup order already matches the mobile reading order.
 *
 * Two additions sit on top of that, neither of which changes the layout:
 *
 *   - a three-dot menu in the top-right corner, which opens the student editor.
 *   - the student's own profile links at the bottom, one icon each, shown only
 *     when that URL exists.
 *
 * The card is otherwise untouched: same classes, same order, same colours.
 */
export default function StudentIdCard() {
  /*
   * Reads the active student from the content store, falling back to the
   * project's original placeholder record if the store is empty (for example
   * after every student has been deleted).
   */
  const student = useActiveStudent()
  const { site, isDefaultLogo, requestEdit } = useContent()
  const hasPhoto = Boolean(student?.photo)

  const fields = STUDENT_FIELDS.map((field) => ({
    ...field,
    value: student?.[field.key] ?? '',
  }))

  /*
   * One action, so one menu item, and it opens the editor straight away - there is
   * nothing in between to ask for.
   */
  const menuItems = [
    {
      key: 'edit-student',
      label: 'Edit student',
      icon: 'fileText',
      onSelect: () => requestEdit({ kind: 'student' }),
    },
  ]

  /*
   * The student's own profile links, as a horizontal row of icons.
   *
   * Each network is present only when that student actually has a URL for it. The
   * rule lives in LinkField, which renders nothing for an empty URL, so there is
   * no way to end up with an icon that opens a blank page - and the container
   * below is gated on the same four booleans, so a student with no links gets no
   * empty strip either.
   */
  const socialLinks = [
    { label: 'GitHub', url: student?.githubUrl, kind: 'github' },
    { label: 'LinkedIn', url: student?.linkedinUrl, kind: 'linkedin' },
    { label: 'YouTube', url: student?.youtubeUrl, kind: 'youtube' },
    { label: 'Instagram', url: student?.instagramUrl, kind: 'instagram' },
  ].filter((link) => Boolean(link.url))

  return (
    <section className="id-card" aria-labelledby="id-card-title">
      <div className="id-card__top">
        <span
          className={
            isDefaultLogo ? 'id-card__emblem' : 'id-card__emblem id-card__emblem--full'
          }
        >
          <img src={site.logo.src} alt="" width="40" height="40" />
        </span>
        <div className="id-card__top-text">
          {/* This visible label is the card's heading, so it is not duplicated
              for assistive technology. */}
          <h2 className="id-card__label" id="id-card-title">
            Lab Identification Card
          </h2>
          <p className="id-card__org">{site.universityName}</p>
        </div>

        <ContextMenu
          className="id-card__menu"
          label="Student options"
          items={menuItems}
        />
      </div>

      <div className="id-card__body">
        {/* ---- photo placeholder ---- */}
        <div className="id-photo">
          {hasPhoto ? (
            <img src={student.photo} alt={`Photograph of ${student.name}`} />
          ) : (
            <div className="id-photo__hint">
              <Icon name="user" size={34} strokeWidth={1.4} />
              <span className="id-photo__text">Photo</span>
            </div>
          )}
        </div>

        {/* ---- the five required fields, in the brief's order ---- */}
        <dl className="id-card__fields">
          {fields.map((field) => (
            <div className="id-field" key={field.key}>
              {/* The colon sits in the label so each row reads
                  "Name: Your Name" exactly as specified. */}
              <dt className="id-field__label">{field.label}:</dt>
              <dd className="id-field__value">{field.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* ---- the student's own profile links, one icon each, in a row ---- */}
      {socialLinks.length > 0 && (
        <nav className="id-card__social" aria-label="Student profile links">
          {socialLinks.map((link) => (
            <LinkField key={link.kind} label={link.label} url={link.url} kind={link.kind} />
          ))}
        </nav>
      )}

      <div className="id-card__strip" aria-hidden="true" />
      <div className="id-card__foot">
        <span>{site.labName}</span>
        <span className="badge badge--success">
          <span className="badge__dot" />
          {student ? 'Active' : 'No student'}
        </span>
      </div>
    </section>
  )
}