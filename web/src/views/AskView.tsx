import { useEffect, useMemo, useRef, useState } from 'react'
import { Clock, Cpu, GitCommitHorizontal, History, Info, Loader2, Quote, Search, Sparkles, Zap } from 'lucide-react'
import { useApp, MODE_INFO, ghBlob, fmt } from '../lib/store'
import { go, useRoute } from '../lib/router'
import { AnswerText } from '../components/AnswerText'
import { CodeView } from '../components/CodeView'
import { FileTree } from '../components/FileTree'
import { routesToHistory } from '../lib/search'
import { embedQuery, loadEmbedder, type Progress } from '../lib/embed'
import { liveAsk } from '../lib/api'
import type { Answer, Chunk, Citation, Mode } from '../lib/types'

interface Source {
  n: number; kind: string; file: string; symbol: string; start: number; end: number
  commit: string | null; author: string | null; date: string | null; url: string | null
  used: boolean; chunk?: Chunk; score?: number
}

interface Entry {
  q: string
  kind: 'demo' | 'live' | 'retrieval'
  answer?: Answer
  sources: Source[]
  loading?: string | null
  progress?: Progress | null
  error?: string | null
  modeUsed?: Mode
  searchMs?: number
  history?: boolean
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim()
const RECENT = 'gitcontext.recent'

export function AskView() {
  const { data, mode, live, apiUrl, model } = useApp()
  const route = useRoute()
  const q = route.params.get('q') ?? ''
  const [input, setInput] = useState(q)
  const [entry, setEntry] = useState<Entry | null>(null)
  const [active, setActive] = useState<number | null>(null)
  const [typed, setTyped] = useState<number>(Infinity)
  const [recent, setRecent] = useState<string[]>(() => JSON.parse(localStorage.getItem(RECENT) ?? '[]'))
  const run = useRef(0)

  const byQ = useMemo(() => new Map(data.answers.map((a) => [norm(a.question), a])), [data.answers])
  const shown = q || data.answers[0]?.question || ''

  useEffect(() => { setInput(q) }, [q])

  useEffect(() => {
    if (!shown) return
    const id = ++run.current
    const pre = byQ.get(norm(shown))
    setActive(null)
    if (q) {
      const r = [shown, ...recent.filter((x) => x !== shown)].slice(0, 8)
      setRecent(r); localStorage.setItem(RECENT, JSON.stringify(r))
    }

    if (live && apiUrl) {
      setEntry({ q: shown, kind: 'live', sources: [], loading: `Retrieving with ${MODE_INFO[mode].name} search and generating with ${model}…` })
      liveAsk(apiUrl, shown, mode, model).then(
        (a) => { if (run.current === id) { setEntry({ q: shown, kind: 'live', answer: a, sources: fromAnswer(a, data.chunk), modeUsed: mode }); animate(a.answer) } },
        (e) => { if (run.current === id) setEntry({ q: shown, kind: 'live', sources: [], error: (e as Error).message }) },
      )
      return
    }
    if (pre) {
      setEntry({ q: shown, kind: 'demo', answer: pre, sources: fromAnswer(pre, data.chunk), modeUsed: 'hybrid' })
      if (q) animate(pre.answer); else setTyped(Infinity)
      return
    }
    // Not pre-generated: run the real retrieval in the browser and show the sources.
    const useMode: Mode = mode === 'rerank' ? 'hybrid' : mode
    const history = routesToHistory(shown)
    setEntry({ q: shown, kind: 'retrieval', sources: [], loading: 'Searching…', modeUsed: useMode, history })
    ;(async () => {
      try {
        let vec: Float32Array | null = null
        if (useMode !== 'bm25')
          await loadEmbedder((p) => {
            if (run.current === id) setEntry((e) => e && { ...e, loading: 'Loading the embedding model (once, ~34 MB)…', progress: p })
          })
        const t0 = performance.now()
        if (useMode !== 'bm25') vec = await embedQuery(data.index.prefix, shown)
        const res = data.index.search(useMode, shown, vec, 5)
        const ms = performance.now() - t0
        if (run.current !== id) return
        setEntry({
          q: shown, kind: 'retrieval', modeUsed: useMode, searchMs: ms, history,
          sources: res.map((r, i) => ({ ...fromChunk(r.chunk, i + 1), used: true, score: r.score })),
        })
        setActive(1)
      } catch (e) {
        if (run.current === id) setEntry({ q: shown, kind: 'retrieval', sources: [], error: (e as Error).message })
      }
    })()
  }, [shown, live, apiUrl, mode]) // eslint-disable-line

  function animate(text: string) {
    setTyped(0)
    const total = text.length
    const step = Math.max(3, Math.ceil(total / 90))
    let i = 0
    const t = setInterval(() => {
      i += step
      setTyped(i)
      if (i >= total) { clearInterval(t); setTyped(Infinity) }
    }, 16)
  }

  const submit = (text: string) => {
    const t = text.trim()
    if (t) go('ask', '', { q: t })
  }

  const sel = entry?.sources.find((s) => s.n === active) ?? entry?.sources.find((s) => s.used) ?? entry?.sources[0]
  const citedFiles = new Set(entry?.sources.filter((s) => s.used).map((s) => s.file))
  const valid = new Set(entry?.answer?.citations.map((c) => c.n))

  return (
    <div className="page">
      {!q && <Hero />}
      <form className="askbar" onSubmit={(e) => { e.preventDefault(); submit(input) }}>
        <Search size={18} className="faint" />
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about psf/requests… e.g. Where are redirects followed?" aria-label="Question" />
        <button className="btn primary" type="submit">Ask</button>
      </form>
      <Suggestions onPick={submit} current={shown} recent={recent} />

      <div className="ask-layout" style={{ marginTop: 18 }}>
        <aside className="card tree-col sticky">
          <div className="card-h"><Sparkles size={15} /> Repository</div>
          <FileTree files={Object.keys(data.files)} marked={citedFiles} selected={sel?.file} onSelect={(f) => go('repo', f)} filter={false} />
        </aside>

        <section className="stack" style={{ minWidth: 0 }}>
          <div className="card answer-card">
            <h2 className="answer-q"><Sparkles size={20} />{entry?.q ?? shown}</h2>
            {entry?.loading && <Loading text={entry.loading} progress={entry.progress} />}
            {entry?.error && <div className="notice warn"><Info size={16} />{entry.error}</div>}
            {entry?.answer && (
              <>
                <AnswerText text={entry.answer.answer.slice(0, typed)} onCite={setActive} active={sel?.n} valid={valid} />
                {typed !== Infinity && <span className="cursor" />}
                <AnswerMeta entry={entry} />
              </>
            )}
            {entry?.kind === 'retrieval' && !entry.loading && !entry.error && <RetrievalNote entry={entry} />}
          </div>
          {sel && <SourceDetail s={sel} />}
        </section>

        <aside className="card sticky">
          <div className="card-h"><Quote size={15} /> {entry?.kind === 'retrieval' ? 'Top sources' : 'Citations'}
            <span className="faint small" style={{ marginLeft: 'auto' }}>{entry?.sources.filter((s) => s.used).length ?? 0}</span>
          </div>
          <div className="card-b cites">
            {entry?.sources.map((s) => <CiteCard key={s.n} s={s} on={sel?.n === s.n} onClick={() => setActive(s.n)} />)}
            {entry && !entry.loading && entry.sources.length === 0 && <div className="faint small">No sources.</div>}
            {entry?.answer && entry.sources.some((s) => !s.used) && (
              <div className="faint small">Faded cards were retrieved and shown to the model but not cited.</div>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}

function Hero() {
  const { data } = useApp()
  const hy = data.meta.eval.retrieval.find((r) => r.mode === 'hybrid')!
  return (
    <div className="hero">
      <div>
        <h1>Ask a codebase anything. Get answers that cite the exact lines.</h1>
        <p>
          GitContext indexes <a href={data.meta.repo_url} target="_blank" rel="noreferrer">psf/requests</a> with
          AST-aware chunking, hybrid search (embeddings + BM25) and a local LLM that must cite its sources.
          Everything below is real output; nothing to install.
        </p>
        <div className="steps">
          <span><b>1</b> Pick a question or type your own</span>
          <span><b>2</b> Click a citation to see the code</span>
          <span><b>3</b> Compare retrieval modes in <a href="#/search">Search</a></span>
        </div>
      </div>
      <div className="kpis">
        <div className="kpi"><b>{hy.r5.toFixed(2)}</b><span>Recall@5, hybrid search</span></div>
        <div className="kpi"><b>{data.gold.length}</b><span>hand-labelled eval questions</span></div>
        <div className="kpi"><b>{fmt(data.meta.code_chunks)}</b><span>AST chunks from {data.meta.files} files</span></div>
        <div className="kpi"><b>{Math.round(hy.p50)} ms</b><span>median search latency (CPU)</span></div>
      </div>
    </div>
  )
}

function Suggestions({ onPick, current, recent }: { onPick: (q: string) => void; current: string; recent: string[] }) {
  const { data } = useApp()
  const extra = recent.filter((r) => !data.answers.some((a) => norm(a.question) === norm(r))).slice(0, 4)
  const [all, setAll] = useState(false)
  const list = all ? data.answers : data.answers.filter((a, i) => i < 5 || a.scope === 'all' || norm(a.question) === norm(current))
  return (
    <div className="suggest">
      {list.map((a) => (
        <button key={a.question} className={`chip ${a.scope === 'all' ? 'hist' : ''}`} onClick={() => onPick(a.question)}
          style={norm(current) === norm(a.question) ? { borderColor: 'var(--accent)', color: 'var(--accent-ink)' } : undefined}
          title={a.scope === 'all' ? 'Answered from commit history' : 'Answered from code'}>
          {a.scope === 'all' && <History size={12} style={{ verticalAlign: -2, marginRight: 4 }} />}
          {a.question}
        </button>
      ))}
      {extra.map((r) => (
        <button key={r} className="chip" onClick={() => onPick(r)}><Clock size={12} style={{ verticalAlign: -2, marginRight: 4 }} />{r}</button>
      ))}
      <button className="chip" style={{ fontWeight: 600 }} onClick={() => setAll(!all)}>{all ? 'Fewer examples' : `+${data.answers.length - list.length} more examples`}</button>
    </div>
  )
}

function Loading({ text, progress }: { text: string; progress?: Progress | null }) {
  const pct = progress && progress.total ? Math.round((progress.loaded / progress.total) * 100) : null
  return (
    <div>
      <div className="row muted"><Loader2 size={16} className="spin" />{text}</div>
      {pct !== null && <div className="progress" style={{ marginTop: 8 }}><div style={{ width: `${pct}%` }} /></div>}
      <div className="skeleton" style={{ width: '92%', marginTop: 14 }} />
      <div className="skeleton" style={{ width: '80%' }} />
      <div className="skeleton" style={{ width: '64%' }} />
    </div>
  )
}

function AnswerMeta({ entry }: { entry: Entry }) {
  const a = entry.answer!
  return (
    <div className="meta-row">
      <span><Cpu size={13} />{a.model}{entry.kind === 'demo' ? ' · pre-generated on CPU' : ' · your machine'}</span>
      <span><Zap size={13} />{MODE_INFO[(a.mode as Mode) ?? 'hybrid']?.name ?? a.mode} retrieval {fmt(a.timing_ms.retrieve)} ms</span>
      <span><Clock size={13} />generation {(a.timing_ms.generate / 1000).toFixed(1)} s</span>
      <span><Quote size={13} />{a.citations.length} cited of {a.sources.length} sources{a.inferred_citations ? ' (inferred)' : ''}</span>
      {a.invalid_citations.length > 0 && <span>dropped invalid: {a.invalid_citations.map((n) => `[${n}]`).join(' ')}</span>}
      {a.scope === 'all' && <span><History size={13} />routed to commit history</span>}
    </div>
  )
}

function RetrievalNote({ entry }: { entry: Entry }) {
  const { data } = useApp()
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="notice">
        <Info size={16} />
        <div>
          <b>Live retrieval ran in your browser</b> ({MODE_INFO[entry.modeUsed ?? 'hybrid'].name}, {entry.searchMs?.toFixed(0)} ms over {data.index.chunks.length} chunks).
          Writing the answer needs the local LLM, so this public demo only pre-generated answers for the suggested questions.
          These are the sources GitContext would hand to the model. <a href="#/about">Run it locally</a> or connect your API in settings to get full answers.
        </div>
      </div>
      {entry.history && (
        <div className="notice warn"><History size={16} />This looks like a history question (why/when/which commit). The full system routes it to commit history; the browser demo searches code only.</div>
      )}
    </div>
  )
}

function CiteCard({ s, on, onClick }: { s: Source; on: boolean; onClick: () => void }) {
  const hist = ['commit', 'pr', 'issue'].includes(s.kind)
  return (
    <button className={`cite-card ${on ? 'on' : ''} ${s.used ? 'used' : ''}`} onClick={onClick} style={s.used ? undefined : { opacity: 0.6 }}>
      <div className="top">
        <span className="n">{s.n}</span>
        <span className="truncate">{hist ? `${s.kind} ${s.commit?.slice(0, 8) ?? ''}` : s.file.split('/').pop()}</span>
        {!hist && <span className="lines">L{s.start}–{s.end}</span>}
      </div>
      <div className="sym">{hist ? s.symbol : `${s.symbol === '<module>' ? 'module' : s.symbol}()`.replace('()', s.kind === 'class' ? '' : '()')}</div>
      {!hist && <div className="cm truncate">{s.file}</div>}
      {s.score !== undefined && <div className="cm mono">score {s.score.toFixed(4)}</div>}
    </button>
  )
}

function SourceDetail({ s }: { s: Source }) {
  const { data } = useApp()
  const commit = data.meta.indexed_at_commit
  if (['commit', 'pr', 'issue'].includes(s.kind)) {
    return (
      <div className="card">
        <div className="card-h"><GitCommitHorizontal size={16} /> {s.kind} {s.commit?.slice(0, 10)}
          {s.url && <a href={s.url} target="_blank" rel="noreferrer" className="small" style={{ marginLeft: 'auto' }}>Open on GitHub</a>}
        </div>
        <div className="card-b">
          <div style={{ fontWeight: 700, marginBottom: 6 }}>{s.symbol}</div>
          <pre className="cmd" style={{ whiteSpace: 'pre-wrap' }}>{s.chunk?.text ?? ''}</pre>
        </div>
      </div>
    )
  }
  const src = data.files[s.file]
  if (!src) return null
  const end = Math.min(s.end, s.start + 80)
  return (
    <div className="stack" style={{ gap: 8 }}>
      <CodeView path={`${s.file}`} code={src} highlight={[s.start, s.end]} window={[Math.max(1, s.start - 2), end + 2]}
        githubUrl={ghBlob(commit, s.file, s.start, s.end)}
        title={<span className="pill">{s.kind} {s.symbol}</span>} maxHeight={420} scrollToHighlight={false} />
      {s.chunk?.commit && (
        <div className="faint small row" style={{ flexWrap: 'wrap' }}>
          <GitCommitHorizontal size={14} /> last changed in <span className="mono">{s.chunk.commit.slice(0, 8)}</span>
          by {s.chunk.author} on {s.chunk.date}{s.chunk.message ? <>: <i className="truncate" style={{ maxWidth: 420 }}>{s.chunk.message}</i></> : null}
          · <a href={`#/repo/${s.file}?chunk=${s.chunk.id}`}>open in explorer</a>
        </div>
      )}
    </div>
  )
}

function fromAnswer(a: Answer, chunk: (id?: string | null) => Chunk | undefined): Source[] {
  const used = new Set(a.citations.map((c) => c.n))
  return a.sources.map((c: Citation) => ({
    n: c.n, kind: c.kind, file: c.file_path, symbol: c.symbol, start: c.start_line, end: c.end_line,
    commit: c.commit, author: c.author, date: c.last_modified, url: c.url, used: used.has(c.n), chunk: chunk(c.id),
  })).sort((x, y) => Number(y.used) - Number(x.used) || x.n - y.n)
}

function fromChunk(c: Chunk, n: number): Source {
  return { n, kind: c.type, file: c.file, symbol: c.symbol, start: c.start, end: c.end, commit: c.commit, author: c.author, date: c.date, url: c.url ?? null, used: true, chunk: c }
}
