import { useEffect, useMemo, useState } from 'react'
import { Boxes, GitCommitHorizontal, MessageSquareText, Puzzle } from 'lucide-react'
import { useApp, ghBlob, fmt } from '../lib/store'
import { go, useRoute } from '../lib/router'
import { FileTree } from '../components/FileTree'
import { CodeView } from '../components/CodeView'
import type { Chunk } from '../lib/types'

const TYPE_ORDER = ['class', 'method', 'function', 'module']

export function RepoView() {
  const { data } = useApp()
  const route = useRoute()
  const files = Object.keys(data.files)
  const file = route.path && data.files[route.path] ? route.path : 'src/requests/sessions.py'
  const chunks = useMemo(() => data.index.chunks.filter((c) => c.file === file).sort((a, b) => a.start - b.start), [file, data.index.chunks])
  const counts = useMemo(() => {
    const m: Record<string, number> = {}
    for (const c of data.index.chunks) m[c.file] = (m[c.file] ?? 0) + 1
    return m
  }, [data.index.chunks])
  const [sel, setSel] = useState<string | null>(route.params.get('chunk'))
  useEffect(() => { setSel(route.params.get('chunk') ?? chunks.find((c) => c.type !== 'module')?.id ?? null) }, [file, route.params.get('chunk')]) // eslint-disable-line
  const chunk = chunks.find((c) => c.id === sel)

  // Prefer the innermost chunk at a line (method over its class summary).
  const pick = (line: number) => {
    const hits = chunks.filter((c) => c.start <= line && line <= c.end)
    hits.sort((a, b) => (a.end - a.start) - (b.end - b.start))
    if (hits[0]) setSel(hits[0].id)
  }
  const bands = chunks.filter((c) => c.type !== 'class').map((c) => ({ start: c.start, end: c.end, id: c.id }))
  const types = TYPE_ORDER.map((t) => [t, chunks.filter((c) => c.type === t).length] as const)

  return (
    <div className="page">
      <h1 className="page-title">Repository explorer</h1>
      <p className="page-sub">Every file is parsed with tree-sitter and split along real code boundaries. Click any line to see the chunk it belongs to and the metadata that gets indexed with it.</p>
      <div className="ask-layout">
        <aside className="card sticky tree-col" style={{ maxHeight: 'calc(100vh - 120px)', overflow: 'auto' }}>
          <div className="card-h"><Boxes size={15} /> {data.meta.repo}<span className="faint small" style={{ marginLeft: 'auto' }}>chunks</span></div>
          <FileTree files={files} selected={file} counts={counts} onSelect={(f) => go('repo', f)} />
        </aside>
        <section className="stack" style={{ minWidth: 0 }}>
          <div className="row small muted" style={{ flexWrap: 'wrap' }}>
            <select className="btn sm show-narrow" value={file} onChange={(e) => go('repo', e.target.value)} style={{ maxWidth: 280 }} aria-label="File">
              {files.map((f) => <option key={f}>{f}</option>)}
            </select>
            <b style={{ color: 'var(--text)' }}>{chunks.length} chunks</b>
            {types.filter(([, n]) => n).map(([t, n]) => <span key={t} className="typetag">{n} {t}{n > 1 ? (t === 'class' ? 'es' : 's') : ''}</span>)}
            <span>· {fmt(data.files[file].split('\n').length)} lines</span>
          </div>
          <CodeView path={file} code={data.files[file]} bands={bands} selected={sel} onLine={pick}
            highlight={chunk ? [chunk.start, chunk.end] : null} maxHeight={640}
            githubUrl={ghBlob(data.meta.indexed_at_commit, file, chunk?.start, chunk?.end)} />
        </section>
        <aside className="stack sticky">
          {chunk ? <ChunkCard c={chunk} /> : <div className="card card-b muted">Click a line to inspect its chunk.</div>}
          <div className="card">
            <div className="card-h"><Puzzle size={15} /> Chunks in this file</div>
            <div className="card-b" style={{ maxHeight: 300, overflow: 'auto', padding: 8 }}>
              {chunks.map((c) => (
                <button key={c.id} className={`tree-row ${c.id === sel ? 'on' : ''}`} onClick={() => setSel(c.id)}>
                  <span className="typetag" style={{ minWidth: 58, textAlign: 'center' }}>{c.type}</span>
                  <span className="mono truncate small">{c.symbol}</span>
                  <span className="count">L{c.start}</span>
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}

function ChunkCard({ c }: { c: Chunk }) {
  const fields: [string, React.ReactNode][] = [
    ['symbol_name', <span className="mono">{c.symbol}</span>],
    ['chunk_type', c.type],
    ['lines', `${c.start}–${c.end} (${c.end - c.start + 1})`],
    ['last commit', <span className="mono">{c.commit.slice(0, 10)}</span>],
    ['author', c.author],
    ['last_modified', c.date],
  ]
  const question = c.type === 'module' ? `What does ${c.file} set up?` : `What does ${c.symbol} do?`
  return (
    <div className="card">
      <div className="card-h"><span className="typetag">{c.type}</span><span className="mono truncate">{c.symbol}</span></div>
      <div className="card-b">
        <table className="tbl small"><tbody>
          {fields.map(([k, v]) => <tr key={k}><td className="faint">{k}</td><td>{v}</td></tr>)}
        </tbody></table>
        {c.message && (
          <div className="row small muted" style={{ marginTop: 8, alignItems: 'flex-start' }}>
            <GitCommitHorizontal size={14} style={{ flex: 'none', marginTop: 2 }} /><i>{c.message}</i>
          </div>
        )}
        {c.type === 'class' && <div className="faint small" style={{ marginTop: 8 }}>Class chunks hold the header, docstring, attributes and method signatures; each method is its own chunk.</div>}
        <div className="row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
          <button className="btn sm" onClick={() => go('search', '', { q: question, view: 'compare' })}><MessageSquareText size={14} /> Search for it</button>
        </div>
        <details style={{ marginTop: 10 }}>
          <summary className="small muted" style={{ cursor: 'pointer' }}>Text that gets embedded</summary>
          <pre className="cmd" style={{ marginTop: 6, maxHeight: 240, whiteSpace: 'pre-wrap' }}>{c.text}</pre>
        </details>
      </div>
    </div>
  )
}
