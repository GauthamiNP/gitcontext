import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, FileCode2, Folder, FolderOpen } from 'lucide-react'

interface Node { name: string; path: string; children?: Node[] }

function build(paths: string[]): Node[] {
  const root: Node = { name: '', path: '', children: [] }
  for (const p of paths) {
    let cur = root
    p.split('/').forEach((part, i, arr) => {
      const path = arr.slice(0, i + 1).join('/')
      let next = cur.children!.find((c) => c.name === part)
      if (!next) {
        next = { name: part, path, children: i < arr.length - 1 ? [] : undefined }
        cur.children!.push(next)
      }
      cur = next
    })
  }
  const sort = (n: Node[]) => {
    n.sort((a, b) => Number(!!b.children) - Number(!!a.children) || a.name.localeCompare(b.name))
    n.forEach((c) => c.children && sort(c.children))
  }
  sort(root.children!)
  // collapse single-child folder chains: src/requests
  const squash = (n: Node): Node => {
    if (n.children && n.children.length === 1 && n.children[0].children)
      return squash({ ...n.children[0], name: `${n.name}/${n.children[0].name}` })
    return n.children ? { ...n, children: n.children.map(squash) } : n
  }
  return root.children!.map(squash)
}

export function FileTree({ files, selected, marked, counts, onSelect, filter = true }: {
  files: string[]; selected?: string | null; marked?: Set<string>; counts?: Record<string, number>
  onSelect: (path: string) => void; filter?: boolean
}) {
  const [q, setQ] = useState('')
  const shown = useMemo(() => files.filter((f) => f.toLowerCase().includes(q.toLowerCase())), [files, q])
  const tree = useMemo(() => build(shown), [shown])
  // Start with only the folders on the way to the selected / cited files open.
  const [closed, setClosed] = useState<Set<string>>(() => {
    const keep = [selected, ...(marked ?? [])].filter(Boolean) as string[]
    const dirs = new Set(files.flatMap((f) => f.split('/').slice(0, -1).map((_, i, a) => a.slice(0, i + 1).join('/'))))
    const open = keep.length ? keep : files.filter((f) => f.startsWith('src/'))
    return new Set([...dirs].filter((d) => !open.some((f) => f.startsWith(d + '/'))))
  })
  const toggle = (p: string) => setClosed((s) => { const n = new Set(s); if (n.has(p)) n.delete(p); else n.add(p); return n })

  const render = (n: Node, depth: number): React.ReactNode => {
    const pad = { paddingLeft: 8 + depth * 14 }
    if (n.children) {
      const open = q !== '' || !closed.has(n.path)
      return (
        <div key={n.path}>
          <button className="tree-row dir" style={pad} onClick={() => toggle(n.path)}>
            {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            {open ? <FolderOpen size={15} className="folder" /> : <Folder size={15} className="folder" />}
            <span className="truncate">{n.name}</span>
          </button>
          {open && n.children.map((c) => render(c, depth + 1))}
        </div>
      )
    }
    return (
      <button key={n.path} className={`tree-row ${selected === n.path ? 'on' : ''}`} style={{ ...pad, paddingLeft: 22 + depth * 14 }}
        onClick={() => onSelect(n.path)} title={n.path}>
        <FileCode2 size={14} />
        <span className="truncate" style={marked?.has(n.path) ? { fontWeight: 700, color: 'var(--accent-ink)' } : undefined}>{n.name}</span>
        {counts?.[n.path] !== undefined && <span className="count">{counts[n.path]}</span>}
      </button>
    )
  }
  return (
    <div>
      {filter && <input className="tree-filter" placeholder="Filter files…" value={q} onChange={(e) => setQ(e.target.value)} />}
      <div className="tree">{tree.map((n) => render(n, 0))}</div>
    </div>
  )
}
