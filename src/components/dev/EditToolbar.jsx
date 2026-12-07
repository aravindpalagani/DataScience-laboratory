import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

import { useContent } from '../../store/ContentContext.jsx'
import EditPanel from './EditPanel.jsx'

/**
 * Host for the developer surfaces.
 *
 * Mounted once at the app root. There is no toggle ribbon: the way in is to ask
 * for something specific - a card's menu, "+ ADD", or the Developer Mode page.
 * Developer Mode has no PIN, password or token gate, so the editor opens directly.
 */
export default function EditToolbar() {
  const { editorOpen, closeEditor } = useContent()
  const location = useLocation()

  /*
   * A route change must never leave a modal hanging open. Close it on the way out,
   * and let the request go with it: a request that was never answered must not be
   * replayed when the next editor opens.
   */
  useEffect(() => {
    closeEditor()
  }, [location.pathname, closeEditor])

  return <EditPanel open={editorOpen} onClose={closeEditor} />
}
