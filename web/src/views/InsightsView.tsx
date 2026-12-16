import { CheckCircle2, Database, FileCode2, GitBranch, GitCommitHorizontal, GitMerge, GitPullRequest, Tag, Users } from 'lucide-react'
import { useApp, fmt, fmtK } from '../lib/store'
import { Bars } from '../components/Charts'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function InsightsView() {
  const { data } = useApp()
  const m = data.meta
  const a = m.activity
  const stats = [
    { icon: GitCommitHorizontal, v: fmtK(a.commits), l: 'Commits', c: '#6366f1', t: `${fmt(a.commits)} non-merge commits since ${a.first_commit}` },
    { icon: Users, v: fmt(a.contributors), l: 'Contributors', c: '#10b981' },
    { icon: GitMerge, v: fmtK(a.merge_commits), l: 'Merge commits', c: '#f59e0b' },
    { icon: Tag, v: fmt(a.releases), l: 'Release tags', c: '#ef4444' },
    { icon: FileCode2, v: fmt(m.files), l: 'Files indexed', c: '#64748b', t: 'Python source files (tests excluded from retrieval)' },
    { icon: Database, v: fmt(m.code_chunks), l: 'Code chunks', c: '#3b82f6' },
    { icon: GitBranch, v: fmtK(m.history_chunks), l: 'History chunks', c: '#8b5cf6', t: 'Commit messages + changed files, searchable for "why" questions' },
    { icon: GitPullRequest, v: fmt(m.pr_linked_commits), l: 'Commits linked to a PR', c: '#22c55e' },
  ]
  const months = a.by_month.map((d) => {
    const [y, mo] = d.month.split('-')
    return { label: `${MONTHS[Number(mo) - 1]}${mo === '01' ? ` ’${y.slice(2)}` : ''}`, value: d.commits, tip: `${MONTHS[Number(mo) - 1]} ${y}: ${d.commits} commits` }
  })
  const years = a.by_year.map((d) => ({ label: `’${d.year.slice(2)}`, value: d.commits, tip: `${d.year}: ${fmt(d.commits)} commits` }))
  const maxAuthor = a.top_authors[0]?.commits ?? 1
  const types = Object.entries(m.chunk_types).sort((x, y) => y[1] - x[1])

  return (
    <div className="page">
      <div className="row" style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <div className="grow">
          <h1 className="page-title">Repository insights</h1>
          <p className="page-sub"><b>Repository:</b> <a href={m.repo_url} target="_blank" rel="noreferrer">{m.repo}</a> &nbsp; <b>Indexed at:</b> <span className="mono">{m.indexed_at_commit.slice(0, 10)}</span> ({m.indexed_at_date})</p>
        </div>
        <span className="pill live" style={{ marginTop: 8 }}><CheckCircle2 size={13} /> Indexed at HEAD of main</span>
      </div>

      <div className="card card-b">
        <div style={{ fontWeight: 700, fontSize: 17, marginBottom: 14 }}>Repository summary</div>
        <div className="stats">
          {stats.map((s) => (
            <div key={s.l} className="stat" style={{ ['--c' as string]: s.c }} title={s.t}>
              <div className="ic"><s.icon size={22} /></div>
              <div className="v"><div className="num">{s.v}</div><div className="lab">{s.l}</div></div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid2" style={{ marginTop: 16 }}>
        <div className="card">
          <div className="card-h">Commit activity <span className="faint small" style={{ fontWeight: 500 }}>· last 24 months</span></div>
          <div className="card-b"><Bars data={months} labelEvery={3} ariaLabel="Commits per month, last 24 months" /></div>
        </div>
        <div className="card">
          <div className="card-h">Commits per year <span className="faint small" style={{ fontWeight: 500 }}>· {a.first_commit.slice(0, 4)}–{a.last_commit.slice(0, 4)}</span></div>
          <div className="card-b"><Bars data={years} labelEvery={2} format={fmtK} ariaLabel="Commits per year" /></div>
        </div>
      </div>

      <div className="grid2" style={{ marginTop: 16 }}>
        <div className="card">
          <div className="card-h">Top contributors</div>
          <div className="card-b">
            <table className="tbl"><tbody>
              {a.top_authors.map((p) => (
                <tr key={p.name}>
                  <td style={{ width: '40%' }}>{p.name}</td>
                  <td><div className="meter"><div style={{ width: `${(p.commits / maxAuthor) * 100}%` }} /></div></td>
                  <td className="num mono">{fmt(p.commits)}</td>
                </tr>
              ))}
            </tbody></table>
          </div>
        </div>
        <div className="card">
          <div className="card-h">What the index contains</div>
          <div className="card-b">
            <table className="tbl"><tbody>
              {types.map(([t, n]) => (
                <tr key={t}>
                  <td style={{ width: '30%' }}><span className="typetag">{t}</span></td>
                  <td><div className="meter"><div style={{ width: `${(n / types[0][1]) * 100}%` }} /></div></td>
                  <td className="num mono">{fmt(n)}</td>
                </tr>
              ))}
              <tr><td><span className="typetag">commit</span></td><td className="faint small">history chunks, used for "why / when" questions</td><td className="num mono">{fmt(m.history_chunks)}</td></tr>
            </tbody></table>
            <div className="faint small" style={{ marginTop: 10 }}>
              Embeddings: <span className="mono">{m.embed_model}</span> · Reranker: <span className="mono">{m.rerank_model}</span> · LLM: <span className="mono">{m.llm}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
