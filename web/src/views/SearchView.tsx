import { useEffect, useMemo, useRef, useState } from 'react'
import { Award, ChevronDown, ChevronRight, Gauge, Info, Loader2, Search } from 'lucide-react'
import { useApp, MODE_INFO, ghBlob } from '../lib/store'
import { go, useRoute } from '../lib/router'
import { embedQuery, loadEmbedder, type Progress } from '../lib/embed'
import { liveSearch } from '../lib/api'
import { CodeView } from '../components/CodeView'
import { MODES, type Chunk, type GoldRow, type Mode } from '../lib/types'

interface Res { chunk: Chunk; score: number }
interface ModeOut { results: Res[] | null; ms: number | null; rank?: number | null; note?: string; source: 'eval' | 'browser' | 'live' }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim()

export function SearchView() {
  const { data, mode, setMode, live, apiUrl } = useApp()
  const route = useRoute()
  const q = route.params.get('q') ?? data.gold[1].q
  const view = route.params.get('view') ?? 'compare'
  const [input, setInput] = useState(q)
  const [out, setOut] = useState<Partial<Record<Mode, ModeOut>>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [progress, setProgress] = useState<Progress | null>(null)
  const run = useRef(0)
  const gold = useMemo(() => data.gold.find((g) => norm(g.q) === norm(q)) ?? null, [q, data.gold])

  useEffect(() => { setInput(q) }, [q])
  useEffect(() => {
    const id = ++run.current
    setOut({}); setBusy(null)
    if (live && apiUrl) {
      setBusy('Searching with your local API…')
      Promise.all(MODES.map(async (m) => {
        const t = performance.now()
        const r = await liveSearch(apiUrl, q, m, 5)
        const results = r.results.map((h) => ({ chunk: toChunk(h, data.index.byId), score: h.score }))
        return [m, { results, ms: r.took_ms ?? performance.now() - t, source: 'live', rank: gold ? rankOf(results, gold) : undefined }] as const
      })).then((pairs) => { if (run.current === id) { setOut(Object.fromEntries(pairs)); setBusy(null) } },
        (e) => { if (run.current === id) setBusy(`Live search failed: ${(e as Error).message}`) })
      return
    }
    if (gold) {
      const o: Partial<Record<Mode, ModeOut>> = {}
      for (const m of MODES) {
        const g = gold.modes[m]
        o[m] = { results: g.hits.slice(0, 5).map((h) => ({ chunk: data.index.byId.get(h.id)!, score: h.score })).filter((r) => r.chunk), ms: g.ms, rank: g.rank, source: 'eval' }
      }
      setOut(o)
      return
    }
    ;(async () => {
      const o: Partial<Record<Mode, ModeOut>> = {}
      let t = performance.now()
      o.bm25 = { results: data.index.bm25(q, 5), ms: performance.now() - t, source: 'browser' }
      o.rerank = { results: null, ms: null, source: 'browser', note: 'The cross-encoder runs in Python. Pick one of the 90 eval questions to see its rerank results, or connect your local API.' }
      setOut({ ...o })
      setBusy('Loading the embedding model (once, ~34 MB)…')
      try {
        await loadEmbedder((p) => { if (run.current === id) setProgress(p) })
        if (run.current !== id) return
        t = performance.now()
        const vec = await embedQuery(data.index.prefix, q)
        const embedMs = performance.now() - t // query embedding counts toward latency, as in the Python eval
        t = performance.now()
        o.dense = { results: data.index.dense(vec, 5), ms: embedMs + performance.now() - t, source: 'browser' }
        t = performance.now()
        o.hybrid = { results: data.index.hybrid(q, vec, 5), ms: embedMs + performance.now() - t, source: 'browser' }
        setOut({ ...o }); setBusy(null)
      } catch (e) {
        setBusy(`Couldn't load the embedding model (${(e as Error).message}). Keyword search still works.`)
      }
    })()
  }, [q, live, apiUrl]) // eslint-disable-line

  const submit = (t: string) => t.trim() && go('search', '', { q: t.trim(), view })
  const setView = (v: string) => go('search', '', { q, view: v })
  const best = gold ? MODES.filter((m) => out[m]?.rank).sort((a, b) => (out[a]!.rank! - out[b]!.rank!))[0] : null

  return (
    <div className="page">
      <h1 className="page-title">Search</h1>
      <p className="page-sub">Same question, four retrieval strategies. Pick one of the 90 benchmark questions to see where the correct function ranks, or type your own: keyword, semantic and hybrid search run live in your browser.</p>
      <form className="askbar" onSubmit={(e) => { e.preventDefault(); submit(input) }}>
        <Search size={18} className="faint" />
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Search the code…" aria-label="Search query" />
        <button className="btn primary" type="submit">Search</button>
      </form>
      <div className="row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
        <div className="seg" role="tablist">
          <button className={view === 'compare' ? 'on' : ''} onClick={() => setView('compare')}>Compare all</button>
          {MODES.map((m) => (
            <button key={m} className={view === m ? 'on' : ''} onClick={() => { setView(m); setMode(m) }}>{MODE_INFO[m].name}</button>
          ))}
        </div>
        <label className="hctl" style={{ background: 'var(--surface)', color: 'var(--text)', maxWidth: '100%' }}>
          <span className="lbl">Eval question</span>
          <select value={gold ? gold.q : ''} onChange={(e) => e.target.value && submit(e.target.value)} style={{ maxWidth: 340 }}>
            <option value="">Choose one of {data.gold.length}…</option>
            {data.gold.map((g, i) => <option key={g.q} value={g.q}>{i + 1}. {g.q}</option>)}
          </select>
          <ChevronDown size={14} className="chev" />
        </label>
      </div>

      {gold && (
        <div className="notice" style={{ marginTop: 14 }}>
          <Award size={16} />
          <div>Benchmark question. Correct answer: <code className="mono">{gold.symbols.join(' or ')}</code> in <code className="mono">{gold.file}</code>.
            {best ? <> Best here: <b>{MODE_INFO[best].name}</b> (rank {out[best]?.rank}).</> : null} Green results are the correct ones. Results and latencies come from the Python eval run.</div>
        </div>
      )}
      {busy && (
        <div className="notice" style={{ marginTop: 14 }}>
          <Loader2 size={16} className="spin" />
          <div className="grow">{busy}{progress?.total ? <div className="progress" style={{ marginTop: 6 }}><div style={{ width: `${(progress.loaded / progress.total) * 100}%` }} /></div> : null}</div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 16, marginTop: 16 }}>
        {view === 'compare' ? (
          <div className="compare">
            {MODES.map((m) => <CompareCol key={m} m={m} o={out[m]} gold={gold} active={mode === m} />)}
          </div>
        ) : (
          <SingleMode m={view as Mode} o={out[view as Mode]} gold={gold} />
        )}
        <Benchmark />
      </div>
    </div>
  )
}

function CompareCol({ m, o, gold, active }: { m: Mode; o?: ModeOut; gold: GoldRow | null; active: boolean }) {
  return (
    <div className="compare-col card card-b" style={active ? { borderColor: 'var(--accent)' } : undefined}>
      <h4>{MODE_INFO[m].name}{o?.rank === 1 && <span className="badge-best">#1</span>}</h4>
      <div className="sub">
        {o?.ms != null ? `${o.ms < 10 ? o.ms.toFixed(1) : Math.round(o.ms)} ms` : '…'}
        {gold && o ? <> · gold at {o.rank ? <b>#{o.rank}</b> : <b style={{ color: 'var(--bad)' }}>not in top 10</b>}</> : null}
        {o?.source === 'browser' && ' · in your browser'}
      </div>
      {o?.note && <div className="faint small">{o.note}</div>}
      {o?.results?.map((r, i) => (
        <button key={r.chunk.id} className={`mini ${isGold(r.chunk, gold) ? 'gold' : ''}`}
          onClick={() => go('repo', r.chunk.file, { chunk: r.chunk.id })} title="Open in the repository explorer">
          <div className="row"><span className="faint mono">{i + 1}</span><span className="sym truncate">{r.chunk.symbol}</span></div>
          <div className="f truncate">{r.chunk.file}:{r.chunk.start}</div>
        </button>
      ))}
      {!o && <><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /></>}
      <div className="faint small" style={{ marginTop: 6 }}>{MODE_INFO[m].blurb}</div>
    </div>
  )
}

function SingleMode({ m, o, gold }: { m: Mode; o?: ModeOut; gold: GoldRow | null }) {
  const { data } = useApp()
  const [open, setOpen] = useState<string | null>(null)
  useEffect(() => { setOpen(o?.results?.[0]?.chunk.id ?? null) }, [o])
  return (
    <div className="card card-b">
      <div className="row" style={{ marginBottom: 10 }}>
        <b>{MODE_INFO[m].name}</b><span className="muted small">{MODE_INFO[m].blurb}</span>
        <span className="grow" />
        {o?.ms != null && <span className="pill">{o.ms < 10 ? o.ms.toFixed(1) : Math.round(o.ms)} ms</span>}
      </div>
      {o?.note && <div className="notice"><Info size={16} />{o.note}</div>}
      <div className="results">
        {o?.results?.map((r, i) => {
          const g = isGold(r.chunk, gold)
          return (
            <div key={r.chunk.id} className={`result ${g ? 'gold' : ''}`}>
              <div className="result-h" onClick={() => setOpen(open === r.chunk.id ? null : r.chunk.id)}>
                {open === r.chunk.id ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                <span className="rank">{i + 1}</span>
                <span className="typetag">{r.chunk.type}</span>
                <span className="mono truncate" style={{ fontWeight: 600 }}>{r.chunk.symbol}</span>
                <span className="faint truncate hide-sm">{r.chunk.file}:{r.chunk.start}-{r.chunk.end}</span>
                <span className="grow" />
                <span className="score">{r.score.toFixed(4)}</span>
              </div>
              {open === r.chunk.id && data.files[r.chunk.file] && (
                <div style={{ padding: '0 10px 10px' }}>
                  <CodeView path={r.chunk.file} code={data.files[r.chunk.file]} highlight={[r.chunk.start, r.chunk.end]}
                    window={[r.chunk.start, Math.min(r.chunk.end, r.chunk.start + 40)]} maxHeight={320} scrollToHighlight={false}
                    githubUrl={ghBlob(data.meta.indexed_at_commit, r.chunk.file, r.chunk.start, r.chunk.end)} />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Benchmark() {
  const { data } = useApp()
  const rows = data.meta.eval.retrieval
  const bestR5 = Math.max(...rows.map((r) => r.r5))
  return (
    <div className="card">
      <div className="card-h"><Gauge size={16} /> Search mode comparison <span className="faint small" style={{ fontWeight: 500 }}>· {data.gold.length} questions, CPU</span>
        <a href="#/eval" className="small" style={{ marginLeft: 'auto', fontWeight: 500 }}>Full evaluation</a></div>
      <div className="card-b" style={{ overflowX: 'auto' }}>
        <table className="tbl">
          <thead><tr><th>Mode</th><th>Recall@5</th><th className="num">Recall@1</th><th className="num">MRR@10</th><th className="num">Latency p50</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.mode} className={r.r5 === bestR5 ? 'best' : ''}>
                <td>{MODE_INFO[r.mode].name}{r.r5 === bestR5 && ' ✓'}</td>
                <td><div className="row"><div className="meter grow"><div style={{ width: `${r.r5 * 100}%` }} /></div><span className="mono small">{r.r5.toFixed(2)}</span></div></td>
                <td className="num">{r.r1.toFixed(2)}</td>
                <td className="num">{r.mrr.toFixed(2)}</td>
                <td className="num">{r.p50 >= 1000 ? `${(r.p50 / 1000).toFixed(1)} s` : `${r.p50} ms`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function isGold(c: Chunk, g: GoldRow | null) {
  return !!g && g.symbols.includes(c.symbol)
}
function rankOf(rs: Res[], g: GoldRow) {
  const i = rs.findIndex((r) => g.symbols.includes(r.chunk.symbol))
  return i < 0 ? null : i + 1
}
function toChunk(h: { file_path: string; symbol: string; start_line: number; end_line: number; kind: string; text: string; commit: string | null; author: string | null; last_modified: string | null }, byId: Map<string, Chunk>): Chunk {
  for (const c of byId.values()) if (c.file === h.file_path && c.start === h.start_line && c.symbol === h.symbol) return c
  return { id: `${h.file_path}:${h.start_line}`, file: h.file_path, type: h.kind, symbol: h.symbol, start: h.start_line, end: h.end_line, text: h.text, commit: h.commit ?? '', author: h.author, date: h.last_modified ?? '', message: null }
}
