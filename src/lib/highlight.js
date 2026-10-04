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

/*
 * The remaining grammars the language picker offers. C++ and C# depend on the C
 * and JavaScript grammars respectively, so those are imported first. Each is a
 * few kilobytes, and only the languages actually selectable are loaded.
 */
import 'prismjs/components/prism-javascript'
import 'prismjs/components/prism-c'
import 'prismjs/components/prism-cpp'
import 'prismjs/components/prism-java'
import 'prismjs/components/prism-csharp'
import 'prismjs/components/prism-sql'
import 'prismjs/components/prism-markup'

const ALIASES = {
  py: 'python',
  python: 'python',
  sh: 'bash',
  shell: 'bash',
  bash: 'bash',
  console: 'bash',
  js: 'javascript',
  javascript: 'javascript',
  ts: 'javascript',
  typescript: 'javascript',
  java: 'java',
  c: 'c',
  cpp: 'cpp',
  'c++': 'cpp',
  cs: 'csharp',
  csharp: 'csharp',
  'c#': 'csharp',
  sql: 'sql',
  html: 'markup',
  xml: 'markup',
  markup: 'markup',
}

export const SUPPORTED_LANGUAGES = Object.keys(ALIASES)

/** Human label for a language key, used by the code block header badge. */
export function languageLabel(language) {
  const key = ALIASES[language] || language
  const labels = {
    python: 'Python',
    bash: 'Shell',
    javascript: 'JavaScript',
    java: 'Java',
    c: 'C',
    cpp: 'C++',
    csharp: 'C#',
    sql: 'SQL',
    markup: 'HTML',
  }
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
