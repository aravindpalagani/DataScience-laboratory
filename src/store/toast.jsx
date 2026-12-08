import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from '../components/Icon.jsx'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion.js'

/**
 * Save feedback.
 *
 * Every persistence attempt reports its outcome, so a failed save can never be
 * mistaken for a successful one. Messages are announced politely to assistive
 * technology and auto-dismiss, except errors which stay until dismissed.
 */

const ToastContext = createContext(null)

const DURATION = { success: 3000, info: 4000, error: null }

/*
 * How long the exit keyframe in motion.css runs for. Kept in one place so the
 * two never drift apart: the node is removed only after the animation ends.
 */
const EXIT_MS = 180

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const nextId = useRef(1)
  const dismissTimers = useRef(new Map())
  const reducedMotion = usePrefersReducedMotion()

  /* A provider that unmounts mid-exit must not leave timers behind. */
  useEffect(
    () => () => {
      dismissTimers.current.forEach((timer) => window.clearTimeout(timer))
      dismissTimers.current.clear()
    },
    [],
  )

  const dismiss = useCallback(
    (id) => {
      /*
       * Mark first, remove after the exit frame. The message stays in the DOM
       * for those 180ms, so its announcement is still complete, and the list
       * does not jump while the node is fading. Reducing motion removes it at
       * once, because the movement is the only thing the delay buys.
       */
      setToasts((current) =>
        current.map((toast) => (toast.id === id ? { ...toast, leaving: true } : toast)),
      )

      if (dismissTimers.current.has(id)) return

      const remove = () => {
        dismissTimers.current.delete(id)
        setToasts((current) => current.filter((toast) => toast.id !== id))
      }

      if (reducedMotion) {
        remove()
        return
      }

      dismissTimers.current.set(id, window.setTimeout(remove, EXIT_MS))
    },
    [reducedMotion],
  )

  const notify = useCallback(
    (type, message) => {
      const id = nextId.current++
      setToasts((current) => [...current.slice(-2), { id, type, message }])

      const duration = DURATION[type]
      if (duration) window.setTimeout(() => dismiss(id), duration)

      return id
    },
    [dismiss],
  )

  const value = useMemo(
    () => ({
      notify,
      success: (message) => notify('success', message),
      error: (message) => notify('error', message),
      info: (message) => notify('info', message),
      dismiss,
    }),
    [notify, dismiss],
  )

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div className="toast-stack" role="region" aria-label="Notifications">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`toast toast--${toast.type}${toast.leaving ? ' toast--leaving' : ''}`}
              /* Errors interrupt; everything else is announced politely. */
              role={toast.type === 'error' ? 'alert' : 'status'}
              aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
            >
              <span className="toast__icon">
                <Icon
                  name={
                    toast.type === 'success' ? 'checkCircle' : toast.type === 'error' ? 'alert' : 'info'
                  }
                  size={17}
                />
              </span>
              <span className="toast__text">{toast.message}</span>
              <button
                type="button"
                className="toast__close"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss notification"
              >
                <Icon name="close" size={14} />
              </button>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside <ToastProvider>')
  return context
}

/**
 * Warns before a page reload or tab close while there are unsaved edits.
 *
 * Only installed while `dirty` is true, so the prompt never appears during
 * ordinary browsing.
 */
export function useUnsavedChangesWarning(dirty, message) {
  useEffect(() => {
    if (!dirty) return undefined

    const onBeforeUnload = (event) => {
      event.preventDefault()
      // Legacy browsers need a returnValue to show their own prompt.
      event.returnValue = message
      return message
    }

    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty, message])
}