import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useFocusTrap } from '../../hooks/useFocusTrap.js'
import Icon from '../Icon.jsx'

/**
 * Destructive-action confirmation.
 *
 * Nothing is removed on a single click: the confirm step is modal, names the
 * item being deleted, and returns focus to the control that opened it. Escape
 * and the scrim both cancel, so there is no way to be trapped.
 */
export default function ConfirmDialog({
  open,
  title = 'Delete?',
  message,
  confirmLabel = 'Delete',
  onConfirm,
  onCancel,
}) {
  const cardRef = useRef(null)
  useFocusTrap(open, cardRef, onCancel)

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onCancel?.()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onCancel])

  if (!open) return null

  return createPortal(
    <div
      className="dev-confirm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onCancel?.()
      }}
    >
      <div
        ref={cardRef}
        className="dev-confirm__card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dev-confirm-title"
        aria-describedby="dev-confirm-text"
      >
        <h2 className="dev-confirm__title" id="dev-confirm-title">
          {title}
        </h2>
        <p className="dev-confirm__text" id="dev-confirm-text">
          {message}
        </p>
        <div className="dev-confirm__actions">
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn btn--primary" onClick={onConfirm}>
            <Icon name="close" size={15} />
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}