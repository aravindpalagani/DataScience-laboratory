import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import ContentToolbar from './ContentToolbar.jsx'
import EmptyState from './EmptyState.jsx'
import Icon from './Icon.jsx'
import Stagger from './Stagger.jsx'
import { matchesQuery } from '../lib/platform.js'
import { useContent } from '../store/ContentContext.jsx'

/**
 * The student view of Tools, Resources and Lab.
 *
 * One component serves every subject. The entries come from the subject's own
 * content block, so adding a subject or an entry needs no new page, route or
 * component. The three layouts below are section layouts, not subject
 * conditions: Tools is a card grid, Resources groups its links, and Lab is a
 * set of reference cards.
 *
 * Only published entries are shown. Developer Mode sees drafts through its own
 * manager.
 */
export default function SubjectSectionEntries({ subject, section }) {
  const { canEdit } = useContent()
  const [query, setQuery] = useState('')

  const entries = useMemo(
    () =>
      (subject?.content?.[section.id] || []).filter((entry) => entry.published !== false),
    [subject, section.id],
  )

  const results = useMemo(
    () =>
      entries.filter((entry) =>
        matchesQuery(query, [
          entry.title,
          entry.description,
          entry.meta,
          entry.level,
          entry.type,
          (entry.items || []).map((item) => item.label),
        ]),
      ),
    [entries, query],
  )

  if (!subject) {
    return (
      <EmptyState
        icon={section.icon}
        title={`No subject for ${section.label.toLowerCase()}`}
        text="This section is shown inside a subject. Open the subject directory to choose one."
        action={
          <Link className="btn btn--primary" to="/subjects">
            Browse subjects
          </Link>
        }
      />
    )
  }

  const manageLink = `/developer?tab=subjects&subject=${subject.id}&section=${section.id}`
  const emptyText = `No ${section.label.toLowerCase()} have been published for ${subject.name} yet. The subject team adds and publishes these records from Developer Mode.`

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <span className="badge badge--navy">
            <Icon name={section.icon} size={12} />
            {subject.name} &middot; {section.label}
          </span>
          <h1 className="page-head__title">{section.label}</h1>
          <p className="page-head__lead">{section.description}</p>
        </div>
        <div className="page-head__actions">
          <Link className="btn btn--ghost" to={`/subjects/${subject.id}`}>
            <Icon name="arrowLeft" size={15} />
            Subject home
          </Link>
          {canEdit && (
            <Link className="btn btn--primary" to={manageLink}>
              <Icon name="plus" size={15} />
              Manage content
            </Link>
          )}
        </div>
      </div>

      {entries.length > 0 && (
        <ContentToolbar
          query={query}
          onQueryChange={setQuery}
          placeholder={`Search ${section.label.toLowerCase()}`}
          count={results.length}
          total={entries.length}
          onClear={() => setQuery('')}
        />
      )}

      {entries.length === 0 ? (
        <EmptyState
          icon={section.icon}
          title={`No ${section.label.toLowerCase()} published yet`}
          text={emptyText}
          action={
            canEdit ? (
              <Link className="btn btn--primary" to={manageLink}>
                Add the first record
              </Link>
            ) : null
          }
        />
      ) : results.length === 0 ? (
        <EmptyState
          icon="search"
          title="No records match that search"
          text="Clear the search to see everything published in this section."
          action={
            <button type="button" className="btn" onClick={() => setQuery('')}>
              Clear search
            </button>
          }
        />
      ) : (
        <EntryGrid sectionId={section.id} entries={results} fallbackIcon={section.icon} />
      )}
    </>
  )
}

function EntryGrid({ sectionId, entries, fallbackIcon }) {
  if (sectionId === 'tools') {
    return (
      <Stagger className="module-grid">
        {entries.map((entry) => (
          <ToolCard key={entry.id} entry={entry} fallbackIcon={fallbackIcon} />
        ))}
      </Stagger>
    )
  }

  if (sectionId === 'resources') {
    return (
      <Stagger className="resources-grid">
        {entries.map((entry) => (
          <ResourceCard key={entry.id} entry={entry} fallbackIcon={fallbackIcon} />
        ))}
      </Stagger>
    )
  }

  return (
    <Stagger className="lab-grid">
      {entries.map((entry) => (
        <LabCard key={entry.id} entry={entry} fallbackIcon={fallbackIcon} />
      ))}
    </Stagger>
  )
}

function EntryIcon({ entry, fallbackIcon }) {
  return (
    <span className="badge badge--navy">
      <Icon name={entry.icon || fallbackIcon} size={14} />
    </span>
  )
}

function EntryItems({ items = [] }) {
  if (!items.length) return null

  return (
    <ul className="rich__list" style={{ marginTop: 'var(--sp-4)' }}>
      {items.map((item, index) => (
        <li key={`${item.label}-${index}`}>
          {item.url ? (
            <a
              className="chip"
              href={item.url}
              target={item.url.startsWith('http') ? '_blank' : undefined}
              rel={item.url.startsWith('http') ? 'noopener noreferrer' : undefined}
            >
              {item.label}
            </a>
          ) : (
            item.label
          )}
        </li>
      ))}
    </ul>
  )
}

function ToolCard({ entry, fallbackIcon }) {
  const body = (
    <>
      <div className="card__head">
        <EntryIcon entry={entry} fallbackIcon={fallbackIcon} />
      </div>
      <h2 className="card__title" style={{ marginBottom: 'var(--sp-2)' }}>
        {entry.title}
      </h2>
      {entry.description && <p className="rich__p">{entry.description}</p>}
      {entry.items.length > 0 && <EntryItems items={entry.items} />}
      {(entry.type || entry.url) && (
        <span className="chip" style={{ display: 'inline-flex', marginTop: 'var(--sp-3)' }}>
          <Icon name={entry.url?.startsWith('http') ? 'arrowUpRight' : 'arrowRight'} size={12} strokeWidth={1.6} />
          {entry.type || 'Open'}
        </span>
      )}
    </>
  )

  if (!entry.url) {
    return <article className="card card--pad">{body}</article>
  }

  const external = /^https?:\/\//i.test(entry.url)
  return (
    <a
      className="card card--hover card--pad"
      href={entry.url}
      target={external ? '_blank' : undefined}
      rel={external ? 'noopener noreferrer' : undefined}
    >
      {body}
    </a>
  )
}

function ResourceCard({ entry, fallbackIcon }) {
  return (
    <div className="card card--pad">
      <div className="card__head">
        <EntryIcon entry={entry} fallbackIcon={fallbackIcon} />
        <h2 className="card__title" style={{ marginBottom: 0 }}>
          {entry.title}
        </h2>
      </div>
      {entry.description && <p className="rich__p">{entry.description}</p>}
      <EntryItems items={entry.items} />
      {entry.url && (
        <a
          className="btn btn--ghost"
          style={{ marginTop: 'var(--sp-3)' }}
          href={entry.url}
          target={/^https?:\/\//i.test(entry.url) ? '_blank' : undefined}
          rel={/^https?:\/\//i.test(entry.url) ? 'noopener noreferrer' : undefined}
        >
          <Icon name="arrowUpRight" size={14} />
          Open resource
        </a>
      )}
    </div>
  )
}

function LabCard({ entry, fallbackIcon }) {
  return (
    <div className="card card--pad">
      <div className="card__head">
        <EntryIcon entry={entry} fallbackIcon={fallbackIcon} />
        <h2 className="card__title" style={{ marginBottom: 0 }}>
          {entry.title}
        </h2>
      </div>
      {entry.description && <p className="rich__p">{entry.description}</p>}
      <EntryItems items={entry.items} />
      {entry.url && (
        <a
          className="btn btn--ghost"
          style={{ marginTop: 'var(--sp-3)' }}
          href={entry.url}
          target={/^https?:\/\//i.test(entry.url) ? '_blank' : undefined}
          rel={/^https?:\/\//i.test(entry.url) ? 'noopener noreferrer' : undefined}
        >
          <Icon name="arrowUpRight" size={14} />
          Open
        </a>
      )}
    </div>
  )
}
