import { useMemo, useState } from 'react'
import { CheckCircle2, Gauge, ListChecks, Timer } from 'lucide-react'
import { useApp, MODE_INFO } from '../lib/store'
import { go } from '../lib/router'
import { HBars } from '../components/Charts'
import { MODES, type Mode } from '../lib/types'

const METRICS = [
  { k: 'r5', label: 'Recall@5', help: 'Correct function in the top 5 results' },
  { k: 'r1', label: 'Recall@1', help: 'Correct function ranked first' },
  { k: 'mrr', label: 'MRR@10', help: 'Mean reciprocal rank of the correct function' },
  { k: 'file5', label: 'File@5', help: 'Correct file in the top 5' },
] as const

export function EvalView() {
  const { data } = useApp()
  const rows = data.meta.eval.retrieval
  const [metric, setMetric] = useState<(typeof METRICS)[number]['k']>('r5')
  const [filter, setFilter] = useState<'all' | 'miss' | 'diff'>('all')
  const best = Math.max(...rows.map((r) => r[metric]))
  const answers = data.meta.eval.answers.filter((a) => a.value)

  const qs = useMemo(() => data.gold.map((g, i) => ({ ...g, i: i + 1 })).filter((g) => {
    const ranks = MODES.map((m) => g.modes[m].rank)
    if (filter === 'miss') return ranks.some((r) => !r || r > 5)
    if (filter === 'diff') return new Set(ranks.map((r) => (r && r <= 5 ? Math.min(r, 2) : 0))).size > 1
    return true
  }), [data.gold, filter])

  return (
    <div className="page">
      <h1 className="page-title">Evaluation</h1>
      <p className="page-sub">{data.gold.length} hand-labelled questions about psf/requests, each with the function that really answers it. A hit means that function is in the top K results. CPU only, code scope, test files excluded.</p>

      <div className="grid2">
        <div className="card">
          <div className="card-h"><Gauge size={16} /> Retrieval quality
            <div className="seg" style={{ marginLeft: 'auto' }}>
              {METRICS.map((m) => <button key={m.k} className={metric === m.k ? 'on' : ''} onClick={() => setMetric(m.k)} title={m.help}>{m.label}</button>)}
            </div>
          </div>
          <div className="card-b">
            <HBars ariaLabel={`${metric} by retrieval mode`} max={1} format={(v) => v.toFixed(2)}
              data={rows.map((r) => ({ label: MODE_INFO[r.mode as Mode].name, value: r[metric], highlight: r[metric] === best }))} />
            <div className="faint small">{METRICS.find((m) => m.k === metric)!.help}. Highlighted: best mode.</div>
          </div>
        </div>
        <div className="card">
          <div className="card-h"><Timer size={16} /> Latency per query <span className="faint small" style={{ fontWeight: 500 }}>· p50, log scale</span></div>
          <div className="card-b">
            <HBars ariaLabel="Median latency by retrieval mode" log format={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${v} ms`)}
              data={rows.map((r) => ({ label: MODE_INFO[r.mode as Mode].name, value: r.p50, tip: `${MODE_INFO[r.mode as Mode].name}: p50 ${r.p50} ms, p95 ${r.p95} ms` }))} />
            <div className="faint small">The web-trained cross-encoder adds ~1.5 s and doesn't beat hybrid on code, so hybrid is the default.</div>
          </div>
        </div>
      </div>

      <div className="grid2" style={{ marginTop: 16 }}>
        <div className="card">
          <div className="card-h"><ListChecks size={16} /> Full results table</div>
          <div className="card-b" style={{ overflowX: 'auto' }}>
            <table className="tbl">
              <thead><tr><th>Mode</th><th className="num">R@1</th><th className="num">R@5</th><th className="num">File@5</th><th className="num">MRR@10</th><th className="num">p50</th><th className="num">p95</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.mode} className={r.mode === 'hybrid' ? 'best' : ''}>
                  <td>{MODE_INFO[r.mode as Mode].name}</td>
                  <td className="num">{r.r1.toFixed(2)}</td><td className="num">{r.r5.toFixed(2)}</td><td className="num">{r.file5.toFixed(2)}</td>
                  <td className="num">{r.mrr.toFixed(2)}</td><td className="num">{r.p50} ms</td><td className="num">{r.p95} ms</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </div>
        <div className="card">
          <div className="card-h"><CheckCircle2 size={16} /> Answer quality <span className="faint small" style={{ fontWeight: 500 }}>· local LLM, end to end</span></div>
          <div className="card-b">
            <table className="tbl"><tbody>
              {answers.map((a) => <tr key={a.metric}><td>{a.metric.replace(/`/g, '')}</td><td className="num" style={{ fontWeight: 700 }}>{a.value}</td></tr>)}
            </tbody></table>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-h">Every question <span className="faint small" style={{ fontWeight: 500 }}>· rank of the correct function per mode (click to compare)</span>
          <div className="seg" style={{ marginLeft: 'auto' }}>
            <button className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>All {data.gold.length}</button>
            <button className={filter === 'diff' ? 'on' : ''} onClick={() => setFilter('diff')}>Modes disagree</button>
            <button className={filter === 'miss' ? 'on' : ''} onClick={() => setFilter('miss')}>Any miss</button>
          </div>
        </div>
        <div className="card-b" style={{ overflowX: 'auto' }}>
          <table className="tbl">
            <thead><tr><th>#</th><th>Question</th><th className="hide-sm">Answer</th>{MODES.map((m) => <th key={m} className="num">{MODE_INFO[m].name}</th>)}</tr></thead>
            <tbody>{qs.map((g) => (
              <tr key={g.q} className="clickable" onClick={() => go('search', '', { q: g.q, view: 'compare' })}>
                <td className="faint">{g.i}</td>
                <td>{g.q}</td>
                <td className="mono small hide-sm">{g.symbols[0]}</td>
                {MODES.map((m) => <td key={m} className="num"><Rank r={g.modes[m].rank} /></td>)}
              </tr>
            ))}</tbody>
          </table>
          <div className="faint small" style={{ marginTop: 8 }}>Green: ranked first. Amber: top 5. Red: below 5 or not in the top 10 (–).</div>
        </div>
      </div>
    </div>
  )
}

function Rank({ r }: { r: number | null }) {
  const cls = !r || r > 5 ? 'miss' : r === 1 ? 'r1' : 'r5'
  return <span className={`rk ${cls}`}>{r ?? '–'}</span>
}
