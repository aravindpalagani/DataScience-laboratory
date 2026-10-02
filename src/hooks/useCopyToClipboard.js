import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Copy-to-clipboard with a transient confirmation state.
 *
 * Falls back to a hidden textarea plus `execCommand` because the async Clipboard
 * API is unavailable on insecure origins, which is exactly how a lab machine
 * opened from a file:// URL or plain HTTP will behave.
 */
export function useCopyToClipboard({ resetAfter = 2000 } = {}) {
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)
  const timerRef = useRef(null)

  useEffect(() => () => clearTimeout(timerRef.current), [])

  const flash = useCallback(
    (state) => {
      setCopied(state === 'copied')
      setFailed(state === 'failed')
      clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => {
        setCopied(false)
        setFailed(false)
      }, resetAfter)
    },
    [resetAfter],
  )

  const copy = useCallback(
    async (text) => {
      if (!text) return false
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text)
        } else {
          legacyCopy(text)
        }
        flash('copied')
        return true
      } catch {
        flash('failed')
        return false
      }
    },
    [flash],
  )

  return { copied, failed, copy }
}

function legacyCopy(text) {
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0'
  document.body.appendChild(area)
  area.select()
  const ok = document.execCommand('copy')
  document.body.removeChild(area)
  if (!ok) throw new Error('Copy command was rejected')
}
