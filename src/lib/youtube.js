/**
 * YouTube URL handling.
 *
 * The developer may paste any of the shapes YouTube hands out - a watch URL, a
 * short youtu.be link, an embed/shorts/live path, or a bare 11-character ID.
 * All of them normalise to the same ID so the rest of the app never has to
 * care which form was entered.
 */

/** Turns any accepted YouTube input into a bare video ID, or null. */
export function parseYouTubeId(input) {
  if (!input) return null
  const value = String(input).trim()

  // A bare ID.
  if (/^[\w-]{11}$/.test(value)) return value

  try {
    const url = new URL(/^https?:/i.test(value) ? value : `https://${value}`)
    const host = url.hostname.replace(/^www\./, '').toLowerCase()

    if (host === 'youtu.be') {
      const id = url.pathname.slice(1).split('/')[0]
      return /^[\w-]{11}$/.test(id) ? id : null
    }

    if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
      if (url.pathname === '/watch') {
        const v = url.searchParams.get('v')
        return v && /^[\w-]{11}$/.test(v) ? v : null
      }
      const match = url.pathname.match(/^\/(?:embed|shorts|v|live)\/([\w-]{11})/)
      if (match) return match[1]
    }
  } catch {
    // Not a URL at all - fall through to null.
  }

  return null
}

/** Privacy-preserving player URL, autoplaying once the user has pressed play. */
export function youTubeEmbedUrl(id, { autoplay = false } = {}) {
  const params = new URLSearchParams({ rel: '0', modestbranding: '1' })
  if (autoplay) params.set('autoplay', '1')
  return `https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`
}

/**
 * True when a URL is a template value rather than real content.
 *
 * The seed data ships URLs like ".../watch?v=REPLACE_WITH_VIDEO_ID". Those are
 * preserved verbatim in storage, but must never be rendered as if they were
 * working links - so sections keyed off these checks stay hidden until the
 * developer supplies a real URL.
 */
export function isPlaceholderUrl(url) {
  if (!url) return true
  return /(REPLACE[_A-Z]*WITH|your[-_ ]|example\.com|placeholder|TODO)/i.test(String(url))
}