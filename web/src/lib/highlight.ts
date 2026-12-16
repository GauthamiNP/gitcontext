import hljs from 'highlight.js/lib/core'
import python from 'highlight.js/lib/languages/python'

hljs.registerLanguage('python', python)

/** Highlight a whole file, then split into lines while keeping spans that
 *  cross line breaks (docstrings, multi-line strings) balanced per line. */
export function highlightLines(code: string, lang = 'python'): string[] {
  const html = lang === 'text' ? escapeHtml(code) : hljs.highlight(code, { language: lang, ignoreIllegals: true }).value
  const lines: string[] = []
  const open: string[] = []
  let cur = ''
  const re = /(<span[^>]*>)|(<\/span>)|(\n)|([^<\n]+|<)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(html))) {
    if (m[1]) { open.push(m[1]); cur += m[1] }
    else if (m[2]) { open.pop(); cur += m[2] }
    else if (m[3]) { lines.push(cur + '</span>'.repeat(open.length)); cur = open.join('') }
    else cur += m[4]
  }
  lines.push(cur + '</span>'.repeat(open.length))
  return lines
}

export const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
