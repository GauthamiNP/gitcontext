import { BarChart3, BookOpen, FolderGit2, Gauge, MessageSquareText, Search } from 'lucide-react'
import { Github } from './Icons'
import { useApp, GH, fmt } from '../lib/store'

const NAV = [
  { id: 'ask', label: 'Ask', sub: 'Cited answers', icon: MessageSquareText },
  { id: 'search', label: 'Search', sub: 'Compare 4 retrieval modes', icon: Search },
  { id: 'repo', label: 'Repository', sub: 'Browse AST chunks', icon: FolderGit2 },
  { id: 'insights', label: 'Insights', sub: 'Repository activity', icon: BarChart3 },
  { id: 'eval', label: 'Evaluation', sub: '90-question benchmark', icon: Gauge },
  { id: 'about', label: 'How it works', sub: 'Pipeline & run locally', icon: BookOpen },
]

export function Sidebar({ view, open, onNav }: { view: string; open: boolean; onNav: () => void }) {
  const { data } = useApp()
  const m = data.meta
  return (
    <nav className={`sidebar ${open ? 'open' : ''}`}>
      {NAV.map((n) => (
        <a key={n.id} href={`#/${n.id}`} className={`navitem ${view === n.id ? 'active' : ''}`} onClick={onNav}>
          <n.icon size={18} />
          <span>{n.label}<small>{n.sub}</small></span>
        </a>
      ))}
      <div className="side-section">Index</div>
      <div className="side-foot" style={{ marginTop: 0 }}>
        <div className="row"><Github size={14} /><a href={m.repo_url} target="_blank" rel="noreferrer">{m.repo}</a></div>
        <div>{fmt(m.files)} files · {fmt(m.code_chunks)} code chunks</div>
        <div>{fmt(m.history_chunks)} commits indexed</div>
        <div className="mono small">@ {m.indexed_at_commit.slice(0, 10)}</div>
      </div>
      <div className="side-foot">
        <a href={GH} target="_blank" rel="noreferrer" className="row"><Github size={14} /> Source code</a>
        <div>Built with tree-sitter, Qdrant, BM25, bge-small, Ollama, FastAPI</div>
      </div>
    </nav>
  )
}
