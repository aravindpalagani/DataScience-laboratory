import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'

import { useContent } from '../../store/ContentContext.jsx'
import DevModeToggle from './DevModeToggle.jsx'
import DevAccessCard from './DevAccessCard.jsx'
import DevPanel from './DevPanel.jsx'

/**
 * Developer Mode host.
 *
 * Mounted once at the app root. The toggle is always reachable so the mode can be
 * entered; the access card and the editing panel are separate surfaces, and
 * both only exist while they are relevant, which is what keeps every editing
 * control out of the normal student experience.
 *
 * Nothing is written to storage on load, so a visitor who never enables the mode
 * leaves no trace behind.
 *
 * It also owns the route from the public "+ ADD" button into creating an
 * experiment, because that request has to survive the PIN card opening and
 * closing, and it has to be acted on exactly once. Holding it here keeps the
 * button, the PIN card and the panel agreeing on one piece of state rather than
 * each keeping its own copy.
 */
export default function DevToolbar() {
  const {
    devPanelOpen,
    devAccessOpen,
    closeDevPanel,
    closeDevAccess,
    openDevPanel,
    openDevAccess,
    devMode,
    newExperimentRequest,
    clearNewExperimentRequest,
  } = useContent()
  const location = useLocation()

  /*
   * "The visitor clicked + ADD and has not yet proved they may." A ref rather
   * than state: nothing renders from it, and the effect below must not re-run
   * because it changed.
   */
  const pendingNewExperiment = useRef(false)

  /* Set while the editor still has to open a blank experiment. */
  const [createNew, setCreateNew] = useState(false)

  /* A new "+ ADD" request arrived. */
  useEffect(() => {
    if (!newExperimentRequest) return

    if (devMode) {
      /* Already authorised: go straight to the editor. */
      setCreateNew(true)
      openDevPanel()
      return
    }

    /*
     * Not authorised. Remember why, then open the EXISTING PIN card. No second
     * PIN interface is introduced and no access is granted here - the server
     * still verifies the PIN, and nothing is created until it is accepted.
     */
    pendingNewExperiment.current = true
    openDevAccess()
  }, [newExperimentRequest, devMode, openDevPanel, openDevAccess])

  /* The PIN was accepted: continue into the new-experiment flow, if one is pending. */
  const handleUnlocked = () => {
    if (!pendingNewExperiment.current) return
    pendingNewExperiment.current = false
    setCreateNew(true)
    openDevPanel()
  }

  /*
   * The editor has taken the request. Clearing it here stops the effect above
   * firing again, and stops a later click on "+ ADD" being read as the same one.
   */
  const handleCreateNewHandled = () => {
    setCreateNew(false)
    clearNewExperimentRequest()
  }

  /* Dismissing the PIN card abandons the request: no experiment is created. */
  const handleAccessClose = () => {
    pendingNewExperiment.current = false
    closeDevAccess()
  }

  // A route change must never leave a modal hanging open.
  useEffect(() => {
    closeDevPanel()
    closeDevAccess()
  }, [location.pathname, closeDevPanel, closeDevAccess])

  return (
    <>
      <DevModeToggle />
      <DevAccessCard
        open={devAccessOpen}
        onClose={handleAccessClose}
        onUnlocked={handleUnlocked}
      />
      <DevPanel
        open={devPanelOpen}
        onClose={closeDevPanel}
        createNew={createNew}
        onCreateNewHandled={handleCreateNewHandled}
      />
    </>
  )
}