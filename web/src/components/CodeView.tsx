import { useEffect, useMemo, useRef } from 'react'
import { Copy, ExternalLink, FileCode2 } from 'lucide-react'
import { highlightLines } from '../lib/highlight'

export interface Band { start: number; end: number; id: string }

interface Props {
  path: string
  code: string            // full file, or a slice
  firstLine?: number      // line number of code's first line
  highlight?: [number, number] | null
  window?: [number, number] | null // only show these lines (with context)
  bands?: Band[]
  selected?: string | null
  onLine?: (line: number) => void
  maxHeight?: number
  title?: React.ReactNode
  githubUrl?: string
  scrollToHighlight?: boolean
}

export function CodeView({ path, code, firstLine = 1, highlight, window: win, bands, selected, onLine, maxHeight = 460, title, githubUrl, scrollToHighlight = true }: Props) {
  const lines = useMemo(() => highlightLines(code), [code])
  const scroller = useRef<HTMLDivElement>(null)
  const bandAt = useMemo(() => {
    const m = new Map<number, Band>()
    for (const b of bands ?? []) for (let l = b.start; l <= b.end; l++) if (!m.has(l)) m.set(l, b)
    return m
  }, [bands])
  const lo = win ? Math.max(firstLine, win[0]) : firstLine
  const hi = win ? Math.min(firstLine + lines.length - 1, win[1]) : firstLine + lines.length - 1

  useEffect(() => {
    if (!scrollToHighlight || !highlight || !scroller.current) return
    const row = scroller.current.querySelector<HTMLElement>(`[data-ln="${highlight[0]}"]`)
    if (row) scroller.current.scrollTop = row.offsetTop - 40
  }, [highlight?.[0], highlight?.[1], code, scrollToHighlight]) // eslint-disable-line

  const rows = []
  for (let ln = lo; ln <= hi; ln++) {
    const hl = highlight && ln >= highlight[0] && ln <= highlight[1]
    const b = bandAt.get(ln)
    const cls = [hl ? 'hl' : '', b && b.start === ln ? 'chunk-start' : '', b && b.id === selected ? 'sel' : '', onLine ? 'clickable' : ''].join(' ')
    rows.push(
      <tr key={ln} data-ln={ln} className={cls} onClick={onLine ? () => onLine(ln) : undefined}>
        {bands && <td className="band" />}
        <td className="ln">{ln}</td>
        <td className="src" dangerouslySetInnerHTML={{ __html: lines[ln - firstLine] || ' ' }} />
      </tr>,
    )
  }
  return (
    <div className="code" style={{ ['--code-max' as string]: `${maxHeight}px` }}>
      <div className="code-h">
        <FileCode2 size={15} />
        <span className="path truncate">{path}</span>
        {title}
        <span className="grow" />
        {highlight && <span className="faint small hide-sm">Lines {highlight[0]}–{highlight[1]}</span>}
        <button className="iconbtn" style={{ width: 28, height: 28 }} title="Copy"
          onClick={() => navigator.clipboard?.writeText(code.split('\n').slice(lo - firstLine, hi - firstLine + 1).join('\n'))}>
          <Copy size={14} />
        </button>
        {githubUrl && (
          <a className="iconbtn" style={{ width: 28, height: 28 }} href={githubUrl} target="_blank" rel="noreferrer" title="Open on GitHub">
            <ExternalLink size={14} />
          </a>
        )}
      </div>
      <div className="code-scroll" ref={scroller}>
        <table><tbody>{rows}</tbody></table>
      </div>
    </div>
  )
}
