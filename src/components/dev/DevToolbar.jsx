import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

import { useContent } from '../../store/ContentContext.jsx'
import DevModeToggle from './DevModeToggle.jsx'
import DevAccessCard from './DevAccessCard.jsx'
import DevPanel from './DevPanel.jsx'

/**
 * Developer Mode host.
 *
 * Mounted once at the app root. The toggle is always reachable so the mode can
 * be entered; the access card and the editing panel are separate surfaces, and
 * both only exist while they are relevant, which is what keeps every editing
 * control out of the normal student experience.
 *
 * Nothing is written to storage on load, so a visitor who never enables the mode
 * leaves no trace behind.
 */
export default function DevToolbar() {
  const { devPanelOpen, devAccessOpen, closeDevPanel, closeDevAccess } = useContent()
  const location = useLocation()

  // A route change must never leave a modal hanging open.
  useEffect(() => {
    closeDevPanel()
    closeDevAccess()
  }, [location.pathname, closeDevPanel, closeDevAccess])

  return (
    <>
      <DevModeToggle />
      <DevAccessCard open={devAccessOpen} onClose={closeDevAccess} />
      <DevPanel open={devPanelOpen} onClose={closeDevPanel} />
    </>
  )
}