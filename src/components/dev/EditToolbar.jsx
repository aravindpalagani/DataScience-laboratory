import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

import { useContent } from '../../store/ContentContext.jsx'
import EditPanel from './EditPanel.jsx'

/**
 * Host for the editor surface.
 *
 * Mounted once at the app root. There is no toggle, no ribbon and no mode: the only
 * way in is to ask for something specific - the student card's menu, the site
 * card's menu, or "+ ADD" - and each of those asks the store for one editor.
 *
 * Because the routing of that request lives in the store, this component is
 * deliberately thin. It renders the one surface and makes sure a route change never
 * leaves it open.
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