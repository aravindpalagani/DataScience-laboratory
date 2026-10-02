import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useExperiments } from '../store/ContentContext.jsx'
import { useBodyScrollLock, useFocusTrap } from '../hooks/useFocusTrap.js'
import { experimentPath } from './ContextBar.jsx'
import Icon from './Icon.jsx'

/**
 * The "+ ADD" experiment selection interface.
 *
 * Opens as a side panel with a slide-in transition rather than a bare redirect,
 * so the student sees where the next step comes from. Rows toggle membership of
 * the shortlist; "Open" continues into the selected experiment's preview view.
 */
export default function AddExperimentDrawer({ open, onClose, shortlist }) {
  const navigate = useNavigate()
  const panelRef = useRef(null)
  const [closing, setClosing] = useState(false)
  const [activeId, setActiveId] = useState(null)

  // Live catalogue, so the picker always offers exactly what the site shows.
  const EXPERIMENTS = useExperiments()

  useFocusTrap(open && !closing, panelRef, onClose)
  useBodyScrollLock(open && !closing)

  // The last row opened is the sensible default destination.
  useEffect(() => {
    if (open) {
      setClosing(false)
      const last = shortlist.count ? shortlist.added[shortlist.added.length - 1] : null
      // A shortlisted experiment may since have been deleted.
      const stillExists = last && EXPERIMENTS.some((e) => e.id === last)
      setActiveId(stillExists ? last : (EXPERIMENTS[0]?.id ?? null))
    }
  }, [open, shortlist.count, shortlist.added, EXPERIMENTS])

  const dismiss = () => {
    setClosing(true)
    window.setTimeout(() => {
      setClosing(false)
      onClose()
    }, 200)
  }

  if (!open) return null

  const target = EXPERIMENTS.find((experiment) => experiment.id === activeId)
  const canContinue = Boolean(target)

  const handleRowClick = (experiment) => {
    setActiveId(experiment.id)
    if (shortlist.has(experiment.id)) shortlist.remove(experiment.id)
    else shortlist.add(experiment.id)
  }

  /*
   * Portalled to <body> deliberately. The route-transition wrapper animates its
   * transform, and any transformed ancestor becomes the containing block for
   * fixed-position descendants - which would make this panel scroll with the
   * page instead of pinning to the viewport. A modal belongs at the body root
   * regardless, where no page layout or stacking context can trap it.
   */
  return createPortal(
    <>
      <div
        className={`overlay${closing ? ' overlay--closing' : ''}`}
        onClick={dismiss}
        aria-hidden="true"
      />

      <aside
        ref={panelRef}
        className={`drawer${closing ? ' drawer--closing' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        aria-describedby="drawer-desc"
      >
        <header className="drawer__head">
          <div className="drawer__head-text">
            <h2 className="drawer__title" id="drawer-title">
              Select an experiment
            </h2>
            <p className="drawer__sub" id="drawer-desc">
              Add experiments to your list, then open one to begin.
            </p>
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--icon"
            onClick={dismiss}
            aria-label="Close the experiment selector"
          >
            <Icon name="close" size={18} />
          </button>
        </header>

        <div className="drawer__body">
          {EXPERIMENTS.map((experiment) => {
            const added = shortlist.has(experiment.id)
            const selected = experiment.id === activeId

            return (
              <button
                key={experiment.id}
                type="button"
                className={`pick${selected ? ' is-selected' : ''}`}
                onClick={() => handleRowClick(experiment)}
                aria-pressed={selected}
              >
                <span className="pick__thumb">
                  <img
                    src={experiment.previewPoster}
                    alt=""
                    width="208"
                    height="130"
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="pick__thumb-num" aria-hidden="true">
                    {String(experiment.experimentNumber).padStart(2, '0')}
                  </span>
                </span>

                <span className="pick__text">
                  <span className="pick__name">{experiment.shortName}</span>
                  <span className="pick__meta">
                    {experiment.displayNumber} &middot; {experiment.sectionCount} sections
                  </span>
                  <span className="pick__state">
                    <Icon name={added ? 'checkCircle' : 'plus'} size={13} />
                    {added ? 'Added to list' : 'Add to list'}
                  </span>
                </span>
              </button>
            )
          })}
        </div>

        <footer className="drawer__foot">
          <p className="drawer__foot-note">
            {shortlist.count
              ? `${shortlist.count} experiment${shortlist.count > 1 ? 's' : ''} in your list`
              : 'Nothing added yet'}
          </p>
          <button
            type="button"
            className="btn btn--primary"
            disabled={!canContinue}
            onClick={() => {
              dismiss()
              // Let the close animation run before the route changes.
              window.setTimeout(() => navigate(experimentPath(target.id)), 180)
            }}
          >
            Open
            <Icon name="arrowRight" size={16} />
          </button>
        </footer>
      </aside>
    </>,
    document.body,
  )
}
