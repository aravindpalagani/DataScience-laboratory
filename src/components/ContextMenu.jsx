import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import Icon from './Icon.jsx'

const EDGE = 8

/**
 * A subtle three-dot menu, and the one place contextual actions live.
 *
 * Every editable thing on the site gets one of these: the student card, the
 * institutional header card, each experiment card, each part row, and the "+ ADD"
 * button. The menu itself carries no behaviour - it is handed items and renders
 * them - so the actions stay defined next to the thing they act on.
 *
 * Why the panel is portalled
 * --------------------------
 * The cards these sit on all use `overflow: hidden` to clip their decorative
 * borders, and an absolutely positioned descendant is clipped with them. A panel
 * rendered inside the student card or the header card was therefore invisible:
 * measured at 190x55 but cut off by its own card. So the panel is portalled to
 * <body> and positioned with `fixed`, which no ancestor can clip.
 *
 * The other two constraints
 * -------------------------
 * It must NOT trigger whatever the surrounding card does. An experiment card is a
 * single link and a part row is a single link, so the menu is rendered as a
 * SIBLING of the link rather than inside it, and both the trigger and the panel
 * stop propagation. A button inside an anchor is also invalid HTML and would give
 * a keyboard user a focusable descendant of a link.
 *
 * It must close on Escape and on a click outside. Both are handled on the
 * document, so it behaves identically with a mouse, a keyboard or a thumb.
 */
export default function ContextMenu({
  label,
  items = [],
  align = 'right',
  className = '',
  size = 16,
}) {
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState(null)
  const rootRef = useRef(null)
  const triggerRef = useRef(null)
  const panelRef = useRef(null)
  const menuId = useId()

  const visible = items.filter(Boolean)
  const close = useCallback(() => {
    setOpen(false)
    setPosition(null)
    /* Focus returns to the trigger, so the keyboard does not lose its place. */
    triggerRef.current?.focus()
  }, [])

  /**
   * Places the panel against the trigger and keeps it on screen.
   *
   * Read after the panel is in the DOM so its real height is known, then clamped:
   * a menu near the bottom-right of a phone must open upwards rather than run off
   * the edge, which is why the height is measured rather than guessed.
   */
  const reposition = useCallback(() => {
    const trigger = triggerRef.current
    const panel = panelRef.current
    if (!trigger || !panel) return

    const anchor = trigger.getBoundingClientRect()
    const { width, height } = panel.getBoundingClientRect()
    const limit = window.innerWidth - EDGE

    let left = align === 'left' ? anchor.left : anchor.right - width
    left = Math.min(Math.max(EDGE, left), Math.max(EDGE, limit - width))

    let top = anchor.bottom + 6
    if (top + height > window.innerHeight - EDGE) {
      /* Not enough room below: open upwards instead. */
      const above = anchor.top - height - 6
      top = above >= EDGE ? above : Math.max(EDGE, window.innerHeight - height - EDGE)
    }

    setPosition({ left, top, width })
  }, [align])

  useLayoutEffect(() => {
    if (!open) return
    reposition()
  }, [open, reposition])

  /* Keep the panel pinned to the trigger while the page moves under it. */
  useEffect(() => {
    if (!open) return undefined

    const onReflow = () => reposition()
    window.addEventListener('resize', onReflow)
    /* Capture phase, so a scrolling ancestor still reports it. */
    window.addEventListener('scroll', onReflow, true)
    return () => {
      window.removeEventListener('resize', onReflow)
      window.removeEventListener('scroll', onReflow, true)
    }
  }, [open, reposition])

  /* A click anywhere else, including on a scrollbar, dismisses it. */
  useEffect(() => {
    if (!open) return undefined

    const onPointerDown = (event) => {
      const inRoot = rootRef.current?.contains(event.target)
      const inPanel = panelRef.current?.contains(event.target)
      if (!inRoot && !inPanel) setOpen(false)
    }
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close()
    }

    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, close])

  /* A navigation away must never leave the menu hanging open. */
  useEffect(() => {
    const onHide = () => setOpen(false)
    window.addEventListener('pagehide', onHide)
    return () => window.removeEventListener('pagehide', onHide)
  }, [])

  if (visible.length === 0) return null

  return (
    <span className={`ctx-menu${className ? ` ${className}` : ''}`} ref={rootRef}>
      <button
        type="button"
        ref={triggerRef}
        className="ctx-menu__trigger"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title={label}
        /* The card behind this is a link. Without this, choosing Edit would also
           navigate to the page it lives on. */
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          setOpen((current) => !current)
        }}
      >
        <Icon name="more" size={size} />
      </button>

      {open &&
        createPortal(
          <div
            className="ctx-menu__panel"
            id={menuId}
            ref={panelRef}
            role="menu"
            aria-label={label}
            style={{
              left: position?.left ?? 0,
              top: position?.top ?? 0,
              width: position?.width,
              /* Hidden until measured, so it is never seen at the wrong place. */
              visibility: position ? 'visible' : 'hidden',
            }}
            onClick={(event) => event.stopPropagation()}
          >
            {visible.map((item) => (
              <button
                key={item.key}
                type="button"
                role="menuitem"
                className={
                  item.danger
                    ? 'ctx-menu__item ctx-menu__item--danger'
                    : 'ctx-menu__item'
                }
                disabled={item.disabled}
                onClick={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  setOpen(false)
                  setPosition(null)
                  item.onSelect()
                }}
              >
                {item.icon ? (
                  <span className="ctx-menu__icon" aria-hidden="true">
                    <Icon name={item.icon} size={15} />
                  </span>
                ) : null}
                <span>{item.label}</span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </span>
  )
}