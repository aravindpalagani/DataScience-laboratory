import { useState } from 'react'
import { Link } from 'react-router-dom'

import { useContent } from '../../store/ContentContext.jsx'
import { sectionPath } from '../ContextBar.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import Icon from '../Icon.jsx'

/**
 * Developer affordances shown on the live pages.
 *
 * Rendered only while Developer Mode is on, so the student experience is
 * untouched. Nothing here is a new design element: each control reuses the
 * existing .btn and .badge components, so it looks native at every breakpoint.
 */

/** Banner across the top of a page while editing is available. */
export function DevBar({ children, onOpen }) {
  return (
    <div className="dev-ribbon">
      <Icon name="code" size={16} />
      <strong>Developer Mode is on.</strong>
      <span className="dev-ribbon__spacer" />
      {children}
      <button type="button" className="btn btn--primary" onClick={onOpen}>
        <Icon name="plus" size={15} />
        Manage content
      </button>
    </div>
  )
}

/** Small "Edit" button for an experiment card or section row. */
export function DevEditButton({ experimentId, sectionId, onEdit, label = 'Edit' }) {
  const to = sectionId
    ? sectionPath(experimentId, sectionId)
    : `/experiments/${experimentId}/preview`

  return (
    <span className="dev-card__actions" style={{ marginTop: 'var(--sp-3)' }}>
      <button type="button" className="btn" onClick={onEdit}>
        <Icon name="fileText" size={15} />
        {label}
      </button>
      <Link className="btn btn--ghost" to={to}>
        View
        <Icon name="arrowUpRight" size={15} />
      </Link>
    </span>
  )
}

/** Delete control with confirmation, for a card or a record. */
export function DevDeleteButton({ onConfirm, label, title }) {
  return (
    <button
      type="button"
      className="btn btn--ghost btn--icon"
      aria-label={`Delete ${label}`}
      title={`Delete ${label}`}
      onClick={onConfirm}
    >
      <Icon name="trash" size={16} />
      <span className="visually-hidden">Delete {title || label}</span>
    </button>
  )
}

/**
 * Confirms an experiment delete raised from a live page.
 * Kept here so both the panel and the cards share one confirmation style.
 */
export function useDeleteExperiment() {
  const { deleteExperiment } = useContent()
  const [pending, setPending] = useState(null)

  const askDelete = (experiment) =>
    setPending({
      id: experiment.id,
      message: `Are you sure you want to delete “${experiment.experimentName}”? This removes it from the site and renumbers the remaining experiments.`,
    })

  const confirm = () => {
    if (pending) deleteExperiment(pending.id)
    setPending(null)
  }

  const dialog = (
    <ConfirmDialog
      open={Boolean(pending)}
      title="Delete experiment"
      message={pending?.message}
      onCancel={() => setPending(null)}
      onConfirm={confirm}
    />
  )

  return { askDelete, dialog }
}