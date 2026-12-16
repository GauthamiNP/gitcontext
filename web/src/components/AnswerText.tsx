import { Fragment, type ReactNode } from 'react'

// Minimal, safe markdown for LLM answers: paragraphs, lists, fenced code,
// `inline code`, **bold**, and [n] citation markers rendered as buttons.
export function AnswerText({ text, onCite, active, valid }: {
  text: string; onCite?: (n: number) => void; active?: number | null; valid?: Set<number>
}) {
  const blocks: ReactNode[] = []
  const parts = text.split(/```[a-zA-Z0-9]*\n?([\s\S]*?)(?:```|$)/g)
  parts.forEach((p, i) => {
    if (i % 2 === 1) {
      blocks.push(<pre key={i}><code>{p.replace(/\n$/, '')}</code></pre>)
      return
    }
    const paras = p.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean)
    paras.forEach((para, j) => {
      const lines = para.split('\n')
      if (lines.every((l) => /^\s*([-*]|\d+\.)\s+/.test(l))) {
        const ordered = /^\s*\d+\./.test(lines[0])
        const items = lines.map((l, k) => <li key={k}>{inline(l.replace(/^\s*([-*]|\d+\.)\s+/, ''), onCite, active, valid)}</li>)
        blocks.push(ordered ? <ol key={`${i}-${j}`}>{items}</ol> : <ul key={`${i}-${j}`}>{items}</ul>)
      } else {
        blocks.push(<p key={`${i}-${j}`}>{lines.map((l, k) => <Fragment key={k}>{k > 0 && <br />}{inline(l, onCite, active, valid)}</Fragment>)}</p>)
      }
    })
  })
  return <div className="answer-text">{blocks}</div>
}

function inline(s: string, onCite?: (n: number) => void, active?: number | null, valid?: Set<number>): ReactNode[] {
  const out: ReactNode[] = []
  const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\[(\d+)\])/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index))
    if (m[1]) out.push(<code key={m.index}>{m[1].slice(1, -1)}</code>)
    else if (m[2]) out.push(<strong key={m.index}>{m[2].slice(2, -2)}</strong>)
    else {
      const n = Number(m[4])
      if (!valid || valid.has(n))
        out.push(
          <button key={m.index} className={`cite ${active === n ? 'on' : ''}`} onClick={() => onCite?.(n)} title={`Show source ${n}`}>
            {n}
          </button>,
        )
    }
    last = m.index + m[0].length
  }
  if (last < s.length) out.push(s.slice(last))
  return out
}
