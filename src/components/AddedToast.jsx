import { useEffect, useState } from 'react'

import Icon from './Icon.jsx'

/**
 * A brief, centred confirmation after an experiment is added.
 *
 * Deliberately not the app's toast stack: that is pinned to the bottom of the
 * viewport and is used for save and error reporting. This one sits in the centre
 * of the screen, is purely visual confirmation that something was created, and
 * removes itself on a timer.
 *
 * It never blocks anything. The markup is pointer-events:none, so clicks pass
 * straight through to whatever is underneath, and it disappears on its own.
 * Nothing about the page layout changes while it is on screen.
 */

/** How long the confirmation stays up. Short, so it never becomes furniture. */
const VISIBLE_MS = 2400

export default function AddedToast({
  show,
  onShown,
  message = 'Experiment Added Successfully',
}) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!show) {
      setVisible(false)
      return undefined
    }

    setVisible(true)
    const timer = window.setTimeout(() => {
      setVisible(false)
      onShown?.()
    }, VISIBLE_MS)
    return () => window.clearTimeout(timer)
  }, [show, onShown])

  if (!visible) return null

  return (
    <div className="added-toast" role="status" aria-live="polite" data-visible="true">
      <span className="added-toast__mark" aria-hidden="true">
        <Icon name="check" size={16} />
      </span>
      <span className="added-toast__text">{message}</span>
    </div>
  )
}