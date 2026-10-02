import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

import { useContent } from '../../store/ContentContext.jsx'
import DevModeToggle from './DevModeToggle.jsx'
import DevPanel from './DevPanel.jsx'

/**
 * Developer Mode host.
 *
 * Mounted once at the app root. The toggle is always reachable so the mode can
 * be entered; the editing panel itself only exists while the mode is on, which
 * is what keeps every editing control out of the normal student experience.
 *
 * Nothing is written to storage on load, so a visitor who never enables the mode
 * leaves no trace behind.
 */
export default function DevToolbar() {
  const { devPanelOpen, closeDevPanel } = useContent()
  const location = useLocation()

  // A route change must never leave a modal hanging open.
  useEffect(() => {
    closeDevPanel()
  }, [location.pathname, closeDevPanel])

  return (
    <>
      <DevModeToggle />
      <DevPanel open={devPanelOpen} onClose={closeDevPanel} />
    </>
  )
}