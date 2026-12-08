import PhotoPicker from '../dev/PhotoPicker.jsx'
import { ObjectListEditor, ScalarListEditor } from './RecordListEditor.jsx'
import { SelectField, TextAreaField, TextField } from '../dev/fields.jsx'
import {
  CAREER_TYPES,
  HACKATHON_PHASES,
  LEARNING_LEVELS,
  PROJECT_STAGES,
  WORK_MODES,
} from '../../store/platformStore.js'

const ICON_OPTIONS = [
  { value: 'chart', label: 'Chart' },
  { value: 'layers', label: 'Layers' },
  { value: 'code', label: 'Code' },
  { value: 'book', label: 'Book' },
  { value: 'sparkles', label: 'Sparkles' },
  { value: 'database', label: 'Database' },
  { value: 'terminal', label: 'Terminal' },
  { value: 'flask', label: 'Flask' },
  { value: 'cloudSun', label: 'Cloud' },
  { value: 'grid', label: 'Grid' },
]

const STEP_TYPES = [
  { value: 'lesson', label: 'Lesson' },
  { value: 'practice', label: 'Practice' },
  { value: 'project', label: 'Project' },
  { value: 'resource', label: 'Resource' },
]

function subjectOptions(subjects) {
  return subjects.map((subject) => ({ value: subject.id, label: subject.name }))
}

/**
 * The editor form for one platform record.
 *
 * Every field writes directly into the same plain shape the public pages read, so
 * saving a valid form is the only conversion that happens. Nested rows use the
 * shared list editors and keep their public shape.
 */
export default function PlatformRecordForm({
  kind,
  value,
  onChange,
  subjects = [],
  isNew = false,
}) {
  const field = (key) => value?.[key] ?? ''
  const update = (key, next) => onChange({ ...value, [key]: next })

  if (kind === 'subject') {
    return (
      <div className="dev-grid">
        <TextField
          label="Subject name *"
          value={field('name')}
          onChange={(next) => update('name', next)}
          placeholder="Cloud Computing"
          full
        />
        {isNew && (
          <TextField
            label="URL id"
            value={field('id')}
            onChange={(next) => update('id', next)}
            hint="Lowercase letters, numbers and hyphens. Used in the address."
            placeholder="cloud-computing"
          />
        )}
        <TextField
          label="Short name"
          value={field('shortName')}
          onChange={(next) => update('shortName', next)}
          placeholder="Cloud Computing"
        />
        <TextField
          label="Code"
          value={field('code')}
          onChange={(next) => update('code', next)}
          placeholder="CC"
        />
        <SelectField
          label="Accent"
          value={field('accent') || 'navy'}
          onChange={(next) => update('accent', next)}
          options={[
            { value: 'red', label: 'MBU red' },
            { value: 'navy', label: 'Navy' },
            { value: 'gold', label: 'Gold' },
          ]}
        />
        <SelectField
          label="Icon"
          value={field('icon') || 'layers'}
          onChange={(next) => update('icon', next)}
          options={ICON_OPTIONS}
        />
        <TextField
          label="Order"
          type="number"
          value={field('order')}
          onChange={(next) => update('order', Number(next))}
          hint="Lower numbers appear first."
        />
        <TextAreaField
          label="Tagline"
          rows={2}
          value={field('tagline')}
          onChange={(next) => update('tagline', next)}
          placeholder="One sentence that explains the subject."
        />
        <TextAreaField
          label="Description"
          rows={4}
          value={field('description')}
          onChange={(next) => update('description', next)}
        />
        <ScalarListEditor
          label="Highlights"
          items={field('highlights')}
          onChange={(next) => update('highlights', next)}
          placeholder="A short, verifiable statement about the subject"
          hint="Shown on the subject dashboard. Keep each one factual."
        />
        <label className="dev-check dev-field--full">
          <input
            type="checkbox"
            checked={value?.published !== false}
            onChange={(event) => update('published', event.target.checked)}
          />
          <span>
            <strong>Published</strong>
            <span className="dev-check__hint">
              Draft subjects are visible only in Developer Mode.
            </span>
          </span>
        </label>
      </div>
    )
  }

  if (kind === 'hackathon') {
    return (
      <div className="dev-grid">
        <TextField
          label="Event title *"
          value={field('title')}
          onChange={(next) => update('title', next)}
          full
        />
        <SelectField
          label="Status"
          value={field('phase') || 'upcoming'}
          onChange={(next) => update('phase', next)}
          options={HACKATHON_PHASES}
        />
        <TextField
          label="Mode"
          value={field('mode')}
          onChange={(next) => update('mode', next)}
          placeholder="Hybrid"
        />
        <TextField
          label="Theme"
          value={field('theme')}
          onChange={(next) => update('theme', next)}
          placeholder="Climate intelligence"
          full
        />
        <TextAreaField
          label="Summary"
          rows={3}
          value={field('summary')}
          onChange={(next) => update('summary', next)}
          hint="One or two sentences shown on the event card."
        />
        <TextAreaField
          label="Full description"
          rows={6}
          value={field('description')}
          onChange={(next) => update('description', next)}
        />
        <TextField
          label="Start date"
          type="date"
          value={field('startDate')}
          onChange={(next) => update('startDate', next)}
        />
        <TextField
          label="End date"
          type="date"
          value={field('endDate')}
          onChange={(next) => update('endDate', next)}
        />
        <TextField
          label="Registration deadline"
          type="date"
          value={field('registrationDeadline')}
          onChange={(next) => update('registrationDeadline', next)}
        />
        <TextField
          label="Submission deadline"
          type="date"
          value={field('submissionDeadline')}
          onChange={(next) => update('submissionDeadline', next)}
        />
        <TextField
          label="Location"
          value={field('location')}
          onChange={(next) => update('location', next)}
          placeholder="Mohan Babu University, Tirupati"
        />
        <TextField
          label="Prize"
          value={field('prize')}
          onChange={(next) => update('prize', next)}
          placeholder="₹50,000 prize pool"
        />
        <TextField
          label="Submission portal URL"
          value={field('submissionUrl')}
          onChange={(next) => update('submissionUrl', next)}
          placeholder="https://"
          full
        />
        <PhotoPicker
          label="Event banner"
          folder="hackathon"
          value={field('banner')}
          onChange={(next) => update('banner', next)}
          onRemove={() => update('banner', '')}
        />
        <ScalarListEditor
          label="Rules and eligibility"
          items={field('rules')}
          onChange={(next) => update('rules', next)}
          placeholder="Eligibility rule or event rule"
        />
        <ObjectListEditor
          label="Problem statements"
          items={field('problemStatements')}
          onChange={(next) => update('problemStatements', next)}
          blank={{ id: '', title: '', description: '' }}
          fields={[
            { key: 'title', label: 'Title', full: true },
            { key: 'description', label: 'Description', type: 'textarea', rows: 3, full: true },
          ]}
          hint="Published to the event page and offered in the registration form."
        />
        <ObjectListEditor
          label="Public teams"
          items={field('teams')}
          onChange={(next) => update('teams', next)}
          blank={{ id: '', name: '', members: '' }}
          titleKey="name"
          fields={[
            { key: 'name', label: 'Team name' },
            { key: 'members', label: 'Members', type: 'textarea', rows: 2, full: true },
          ]}
          hint="Only teams that agreed to be listed publicly."
        />
        <ObjectListEditor
          label="Winners and results"
          items={field('winners')}
          onChange={(next) => update('winners', next)}
          blank={{ id: '', place: '', team: '', project: '' }}
          titleKey="team"
          fields={[
            { key: 'place', label: 'Place' },
            { key: 'team', label: 'Team' },
            { key: 'project', label: 'Project', full: true },
          ]}
        />
        <label className="dev-check">
          <input
            type="checkbox"
            checked={Boolean(value?.registrationEnabled)}
            onChange={(event) => update('registrationEnabled', event.target.checked)}
          />
          <span>
            <strong>Registration open</strong>
            <span className="dev-check__hint">
              Closing this keeps the page but disables the form.
            </span>
          </span>
        </label>
        <label className="dev-check">
          <input
            type="checkbox"
            checked={Boolean(value?.featured)}
            onChange={(event) => update('featured', event.target.checked)}
          />
          <span>
            <strong>Featured</strong>
            <span className="dev-check__hint">Highlighted on the home page.</span>
          </span>
        </label>
        <label className="dev-check dev-field--full">
          <input
            type="checkbox"
            checked={Boolean(value?.published)}
            onChange={(event) => update('published', event.target.checked)}
          />
          <span>
            <strong>Published</strong>
            <span className="dev-check__hint">
              Draft events are hidden from visitors and cannot accept registrations.
            </span>
          </span>
        </label>
      </div>
    )
  }

  if (kind === 'project') {
    return (
      <div className="dev-grid">
        <TextField
          label="Project title *"
          value={field('title')}
          onChange={(next) => update('title', next)}
          full
        />
        <SelectField
          label="Subject"
          value={field('subjectId') || subjects.find((subject) => subject.core)?.id || subjects[0]?.id || ''}
          onChange={(next) => update('subjectId', next)}
          options={subjectOptions(subjects)}
        />
        <TextField
          label="Category"
          value={field('category')}
          onChange={(next) => update('category', next)}
          placeholder="Weather application"
        />
        <TextField
          label="Year"
          value={field('year')}
          onChange={(next) => update('year', next)}
          placeholder="2025"
        />
        <SelectField
          label="Stage"
          value={field('stage') || 'completed'}
          onChange={(next) => update('stage', next)}
          options={PROJECT_STAGES}
        />
        <TextAreaField
          label="Summary"
          rows={3}
          value={field('summary')}
          onChange={(next) => update('summary', next)}
        />
        <TextAreaField
          label="Full description"
          rows={6}
          value={field('description')}
          onChange={(next) => update('description', next)}
        />
        <ScalarListEditor
          label="Technologies"
          items={field('technologies')}
          onChange={(next) => update('technologies', next)}
          placeholder="pandas"
        />
        <ScalarListEditor
          label="Features"
          items={field('features')}
          onChange={(next) => update('features', next)}
          placeholder="What the project does"
        />
        <ScalarListEditor
          label="Team"
          items={field('team')}
          onChange={(next) => update('team', next)}
          placeholder="Student name"
        />
        <TextField
          label="GitHub URL"
          value={field('githubUrl')}
          onChange={(next) => update('githubUrl', next)}
          placeholder="https://github.com/..."
        />
        <TextField
          label="Live demo URL"
          value={field('demoUrl')}
          onChange={(next) => update('demoUrl', next)}
          placeholder="https://"
        />
        <PhotoPicker
          label="Project image"
          folder="project"
          value={field('imageUrl')}
          onChange={(next) => update('imageUrl', next)}
          onRemove={() => update('imageUrl', '')}
        />
        <label className="dev-check">
          <input
            type="checkbox"
            checked={Boolean(value?.featured)}
            onChange={(event) => update('featured', event.target.checked)}
          />
          <span>
            <strong>Featured</strong>
            <span className="dev-check__hint">Shown first in the gallery and on Home.</span>
          </span>
        </label>
        <label className="dev-check dev-field--full">
          <input
            type="checkbox"
            checked={value?.published !== false}
            onChange={(event) => update('published', event.target.checked)}
          />
          <span>
            <strong>Published</strong>
            <span className="dev-check__hint">Draft projects are hidden from visitors.</span>
          </span>
        </label>
      </div>
    )
  }

  if (kind === 'path') {
    return (
      <div className="dev-grid">
        <TextField
          label="Path title *"
          value={field('title')}
          onChange={(next) => update('title', next)}
          full
        />
        <SelectField
          label="Subject"
          value={field('subjectId') || subjects.find((subject) => subject.core)?.id || subjects[0]?.id || ''}
          onChange={(next) => update('subjectId', next)}
          options={subjectOptions(subjects)}
        />
        <SelectField
          label="Level"
          value={field('level') || 'beginner'}
          onChange={(next) => update('level', next)}
          options={LEARNING_LEVELS}
        />
        <TextField
          label="Duration"
          value={field('duration')}
          onChange={(next) => update('duration', next)}
          placeholder="4 weeks"
        />
        <SelectField
          label="Icon"
          value={field('icon') || 'book'}
          onChange={(next) => update('icon', next)}
          options={ICON_OPTIONS}
        />
        <TextAreaField
          label="Summary"
          rows={3}
          value={field('summary')}
          onChange={(next) => update('summary', next)}
        />
        <TextAreaField
          label="Full description"
          rows={5}
          value={field('description')}
          onChange={(next) => update('description', next)}
        />
        <ObjectListEditor
          label="Steps"
          items={field('steps')}
          onChange={(next) => update('steps', next)}
          blank={{ id: '', title: '', description: '', url: '', type: 'lesson', duration: '' }}
          fields={[
            { key: 'title', label: 'Title', full: true },
            { key: 'description', label: 'Description', type: 'textarea', rows: 2, full: true },
            { key: 'url', label: 'Link', full: true },
            { key: 'type', label: 'Type', type: 'select', options: STEP_TYPES },
            { key: 'duration', label: 'Duration' },
          ]}
          hint="Order is the order shown. Portal links start with /; external links start with https://."
        />
        <label className="dev-check">
          <input
            type="checkbox"
            checked={Boolean(value?.featured)}
            onChange={(event) => update('featured', event.target.checked)}
          />
          <span>
            <strong>Featured</strong>
            <span className="dev-check__hint">Highlighted on the home page.</span>
          </span>
        </label>
        <label className="dev-check dev-field--full">
          <input
            type="checkbox"
            checked={value?.published !== false}
            onChange={(event) => update('published', event.target.checked)}
          />
          <span>
            <strong>Published</strong>
            <span className="dev-check__hint">Draft paths are hidden from visitors.</span>
          </span>
        </label>
      </div>
    )
  }

  if (kind === 'career') {
    return (
      <div className="dev-grid">
        <TextField
          label="Role title *"
          value={field('title')}
          onChange={(next) => update('title', next)}
          placeholder="Data Science Intern"
        />
        <TextField
          label="Company *"
          value={field('company')}
          onChange={(next) => update('company', next)}
        />
        <TextField
          label="Company website"
          value={field('companyUrl')}
          onChange={(next) => update('companyUrl', next)}
          placeholder="https://"
        />
        <TextAreaField
          label="About the company"
          rows={3}
          value={field('companyAbout')}
          onChange={(next) => update('companyAbout', next)}
          hint="A short, factual description. Shown on the role page."
          full
        />
        <SelectField
          label="Type"
          value={field('type') || 'Internship'}
          onChange={(next) => update('type', next)}
          options={CAREER_TYPES}
        />
        <SelectField
          label="Work mode"
          value={field('workMode') || 'On-site'}
          onChange={(next) => update('workMode', next)}
          options={WORK_MODES}
        />
        <TextField
          label="Location"
          value={field('location')}
          onChange={(next) => update('location', next)}
          placeholder="Bengaluru"
        />
        <TextField
          label="Deadline"
          type="date"
          value={field('deadline')}
          onChange={(next) => update('deadline', next)}
          hint="After this date the listing is marked expired and applications close."
        />
        <TextField
          label="Posted date"
          type="date"
          value={field('postedAt')}
          onChange={(next) => update('postedAt', next)}
        />
        <TextField
          label="Official application URL"
          value={field('applyUrl')}
          onChange={(next) => update('applyUrl', next)}
          placeholder="https://"
          full
        />
        <TextAreaField
          label="About the role"
          rows={6}
          value={field('description')}
          onChange={(next) => update('description', next)}
        />
        <TextAreaField
          label="Eligibility"
          rows={4}
          value={field('eligibility')}
          onChange={(next) => update('eligibility', next)}
          placeholder="Degree, graduation year, minimum marks"
        />
        <ScalarListEditor
          label="Skills"
          items={field('skills')}
          onChange={(next) => update('skills', next)}
          placeholder="Python"
        />
        <label className="dev-check">
          <input
            type="checkbox"
            checked={Boolean(value?.featured)}
            onChange={(event) => update('featured', event.target.checked)}
          />
          <span>
            <strong>Featured</strong>
            <span className="dev-check__hint">Highlighted on the home page.</span>
          </span>
        </label>
        <label className="dev-check dev-field--full">
          <input
            type="checkbox"
            checked={value?.published !== false}
            onChange={(event) => update('published', event.target.checked)}
          />
          <span>
            <strong>Published</strong>
            <span className="dev-check__hint">
              Only publish verified opportunities. Expired records stay visible with a badge.
            </span>
          </span>
        </label>
      </div>
    )
  }

  /* Subject section entry */
  return (
    <div className="dev-grid">
      <TextField
        label="Title *"
        value={field('title')}
        onChange={(next) => update('title', next)}
        full
      />
      <TextAreaField
        label="Description"
        rows={4}
        value={field('description')}
        onChange={(next) => update('description', next)}
      />
      <TextField
        label="Link"
        value={field('url')}
        onChange={(next) => update('url', next)}
        placeholder="https:// or /subjects/..."
        full
      />
      <SelectField
        label="Icon"
        value={field('icon') || ''}
        onChange={(next) => update('icon', next)}
        options={[{ value: '', label: 'Use the section icon' }, ...ICON_OPTIONS]}
      />
      <TextField
        label="Level"
        value={field('level')}
        onChange={(next) => update('level', next)}
        placeholder="Beginner"
      />
      <TextField
        label="Duration"
        value={field('duration')}
        onChange={(next) => update('duration', next)}
        placeholder="2 hours"
      />
      <TextField
        label="Type"
        value={field('type')}
        onChange={(next) => update('type', next)}
        placeholder="Tutorial"
      />
      <TextField
        label="Extra metadata"
        value={field('meta')}
        onChange={(next) => update('meta', next)}
        placeholder="Author, platform or provider"
      />
      <ObjectListEditor
        label="Links and list items"
        items={field('items')}
        titleKey="label"
        onChange={(next) => update('items', next)}
        blank={{ label: '', url: '' }}
        fields={[
          { key: 'label', label: 'Label', full: true },
          {
            key: 'url',
            label: 'Link (optional)',
            full: true,
          },
        ]}
        hint="Use this for a resource group or a bullet list. Leave the link empty for plain text."
      />
      <label className="dev-check dev-field--full">
        <input
          type="checkbox"
          checked={value?.published !== false}
          onChange={(event) => update('published', event.target.checked)}
        />
        <span>
          <strong>Published</strong>
          <span className="dev-check__hint">
            Draft entries are visible only in Developer Mode.
          </span>
        </span>
      </label>
    </div>
  )
}
