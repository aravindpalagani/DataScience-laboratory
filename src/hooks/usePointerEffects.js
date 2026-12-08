import { useEffect } from 'react'

import { usePrefersReducedMotion } from './usePrefersReducedMotion.js'

/*
 * Phase 4 pointer polish: a small 3D tilt plus spotlight on large cards, and a
 * short magnetic pull on a few prominent CTAs.
 *
 * The effect is entirely delegated from the document. Cards opt in with
 * data-pointer-card and buttons with data-magnetic, so dynamically rendered
 * content works without re-binding anything. Pointer positions are written
 * straight to the element's independent rotate/translate properties; React never
 * re-renders and no layout property is touched.
 *
 * rotate and translate are used instead of transform on purpose:
 *   - Phase 1 hover elevation and button press still own transform.
 *   - Phase 2 reveal still owns translate on cards (tilt uses rotate).
 * The parent grids supply perspective in motion.css.
 *
 * Everything is skipped for reduced motion, coarse pointers and touch input.
 */

const CARD_SELECTOR = '[data-pointer-card]'
const MAGNETIC_SELECTOR = '[data-magnetic]'

const MAX_TILT = 3.4
const MAX_MAGNETIC = 4
const EASE = 0.3
const NEAR = 0.01
const ACTIVE_CLASS = 'is-pointer-active'

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

export function usePointerEffects() {
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    if (reducedMotion) return undefined
    if (typeof window === 'undefined' || typeof window.PointerEvent === 'undefined') {
      return undefined
    }
    if (typeof window.matchMedia !== 'function') return undefined

    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
    if (!finePointer.matches) return undefined

    let frame = 0

    const card = { el: null, rx: 0, ry: 0, tx: 0, ty: 0, sx: 0, sy: 0, active: false, leaving: false }
    const magnet = { el: null, x: 0, y: 0, tx: 0, ty: 0, leaving: false }

    const writeTilt = () => {
      const el = card.el
      if (!el) return
      el.style.setProperty('--spot-x', `${card.sx.toFixed(1)}px`)
      el.style.setProperty('--spot-y', `${card.sy.toFixed(1)}px`)
      const angle = Math.hypot(card.rx, card.ry)
      if (angle < NEAR) {
        el.style.rotate = ''
        return
      }
      /* One axis-angle rotation approximates the small X/Y tilt. */
      el.style.rotate = `${(card.rx / angle).toFixed(4)} ${(card.ry / angle).toFixed(4)} 0 ${angle.toFixed(3)}deg`
    }

    const writeMagnet = () => {
      if (!magnet.el) return
      magnet.el.style.translate = `${magnet.x.toFixed(2)}px ${magnet.y.toFixed(2)}px`
    }

    const tick = () => {
      frame = 0
      let busy = false

      if (card.el) {
        card.rx += (card.tx - card.rx) * EASE
        card.ry += (card.ty - card.ry) * EASE
        if (Math.abs(card.tx - card.rx) < NEAR) card.rx = card.tx
        if (Math.abs(card.ty - card.ry) < NEAR) card.ry = card.ty
        writeTilt()

        if (card.rx !== card.tx || card.ry !== card.ty) {
          busy = true
        } else if (card.leaving) {
          card.el.style.rotate = ''
          card.el.classList.remove(ACTIVE_CLASS)
          card.el.style.removeProperty('--spot-x')
          card.el.style.removeProperty('--spot-y')
          card.el = null
          card.active = false
          card.leaving = false
        }
      }

      if (magnet.el) {
        magnet.x += (magnet.tx - magnet.x) * EASE
        magnet.y += (magnet.ty - magnet.y) * EASE
        if (Math.abs(magnet.tx - magnet.x) < NEAR) magnet.x = magnet.tx
        if (Math.abs(magnet.ty - magnet.y) < NEAR) magnet.y = magnet.ty
        writeMagnet()

        if (magnet.x !== magnet.tx || magnet.y !== magnet.ty) {
          busy = true
        } else if (magnet.leaving) {
          magnet.el.style.translate = ''
          magnet.el = null
          magnet.leaving = false
        }
      }

      if (busy) frame = window.requestAnimationFrame(tick)
    }

    const ensureFrame = () => {
      if (!frame) frame = window.requestAnimationFrame(tick)
    }

    const clearCard = () => {
      if (card.el) {
        card.el.classList.remove(ACTIVE_CLASS)
        card.el.style.rotate = ''
        card.el.style.removeProperty('--spot-x')
        card.el.style.removeProperty('--spot-y')
      }
      card.el = null
      card.active = false
      card.leaving = false
      card.rx = 0
      card.ry = 0
      card.tx = 0
      card.ty = 0
    }

    const clearMagnet = () => {
      if (magnet.el) magnet.el.style.translate = ''
      magnet.el = null
      magnet.leaving = false
      magnet.x = 0
      magnet.y = 0
      magnet.tx = 0
      magnet.ty = 0
    }

    const releaseCard = () => {
      if (!card.el || card.leaving) return
      card.el.classList.remove(ACTIVE_CLASS)
      card.active = false
      card.leaving = true
      card.tx = 0
      card.ty = 0
      ensureFrame()
    }

    const releaseMagnet = () => {
      if (!magnet.el || magnet.leaving) return
      magnet.leaving = true
      magnet.tx = 0
      magnet.ty = 0
      ensureFrame()
    }

    const onPointerMove = (event) => {
      if (event.pointerType && event.pointerType !== 'mouse') return
      const target = event.target
      if (!target || typeof target.closest !== 'function') return

      const cardEl = target.closest(CARD_SELECTOR)
      if (cardEl) {
        if (card.el !== cardEl || !card.el.isConnected) {
          clearCard()
          card.el = cardEl
          card.rx = 0
          card.ry = 0
        }
        card.leaving = false
        if (!card.active) {
          card.active = true
          cardEl.classList.add(ACTIVE_CLASS)
        }

        const rect = cardEl.getBoundingClientRect()
        if (rect.width > 0 && rect.height > 0) {
          const nx = clamp((event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2), -1, 1)
          const ny = clamp((event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2), -1, 1)
          let rx = ny * MAX_TILT
          let ry = -nx * MAX_TILT
          const magnitude = Math.hypot(rx, ry)
          if (magnitude > MAX_TILT) {
            const scale = MAX_TILT / magnitude
            rx *= scale
            ry *= scale
          }
          card.tx = rx
          card.ty = ry
          card.sx = event.clientX - rect.left
          card.sy = event.clientY - rect.top
        }
        ensureFrame()
      } else {
        releaseCard()
      }

      const magnetEl = target.closest(MAGNETIC_SELECTOR)
      if (magnetEl) {
        if (magnet.el !== magnetEl || !magnet.el.isConnected) {
          clearMagnet()
          magnet.el = magnetEl
          magnet.x = 0
          magnet.y = 0
        }
        magnet.leaving = false

        const rect = magnetEl.getBoundingClientRect()
        if (rect.width > 0 && rect.height > 0) {
          /* Use the un-translated centre so the button cannot chase its own offset. */
          const centerX = rect.left + rect.width / 2 - magnet.x
          const centerY = rect.top + rect.height / 2 - magnet.y
          magnet.tx = clamp((event.clientX - centerX) * 0.12, -MAX_MAGNETIC, MAX_MAGNETIC)
          magnet.ty = clamp((event.clientY - centerY) * 0.12, -MAX_MAGNETIC, MAX_MAGNETIC)
        }
        ensureFrame()
      } else {
        releaseMagnet()
      }
    }

    const resetAll = () => {
      if (frame) {
        window.cancelAnimationFrame(frame)
        frame = 0
      }
      clearCard()
      clearMagnet()
    }

    const onVisibilityChange = () => {
      if (document.hidden) resetAll()
    }

    document.addEventListener('pointermove', onPointerMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', resetAll)
    document.addEventListener('pointercancel', resetAll, true)
    window.addEventListener('blur', resetAll)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      document.removeEventListener('pointermove', onPointerMove)
      document.documentElement.removeEventListener('pointerleave', resetAll)
      document.removeEventListener('pointercancel', resetAll, true)
      window.removeEventListener('blur', resetAll)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      resetAll()
    }
  }, [reducedMotion])
}

export default usePointerEffects
