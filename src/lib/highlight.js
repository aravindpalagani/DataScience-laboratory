/**
 * Syntax highlighting.
 *
 * Prism is used rather than a hand-rolled regex pass: it tokenises strings and
 * comments correctly instead of naively matching keywords inside them, which
 * keeps the listing accurate as student code becomes more complex.
 *
 * Only the grammars the lab actually needs are imported, so the added weight is
 * a few kilobytes rather than the whole Prism bundle.
 */
import Prism from 'prismjs'

import { escapeHtml } from './format.js'
import 'prismjs/components/prism-python'
import 'prismjs/components/prism-bash'

const ALIASES = {
  py: 'python',
  python: 'python',
  sh: 'bash',
  shell: 'bash',
  bash: 'bash',
  console: 'bash',
}

export const SUPPORTED_LANGUAGES = Object.keys(ALIASES)

/** Human label for a language key, used by the code block header badge. */
export function languageLabel(language) {
  const key = ALIASES[language] || language
  const labels = { python: 'Python', bash: 'Shell' }
  return labels[key] || key
}

/** Returns highlighted HTML for `code`, or an escaped plain string if unknown. */
export function highlight(code, language = 'python') {
  if (!code) return ''
  const key = ALIASES[language]
  const grammar = key ? Prism.languages[key] : null
  if (!grammar) {
    // No grammar: keep the text safe and readable rather than guessing.
    return escapeHtml(code)
  }
  return Prism.highlight(code, grammar, key)
}
