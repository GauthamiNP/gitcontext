import { useCallback, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Header } from './components/Header'
import { Sidebar } from './components/Sidebar'
import { AskView } from './views/AskView'
import { SearchView } from './views/SearchView'
import { RepoView } from './views/RepoView'
import { InsightsView } from './views/InsightsView'
import { EvalView } from './views/EvalView'
import { AboutView } from './views/AboutView'
import { Ctx } from './lib/store'
import { loadDemo, type DemoData } from './lib/data'
import { useRoute } from './lib/router'
import { applyTheme, initialTheme } from './lib/theme'
import { getApiUrl, health, type Health } from './lib/api'
import type { Mode } from './lib/types'

const VIEWS: Record<string, () => React.ReactElement> = {
  ask: AskView, search: SearchView, repo: RepoView, insights: InsightsView, eval: EvalView, about: AboutView,
}

export default function App() {
  const [data, setData] = useState<DemoData | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [theme, setThemeState] = useState(initialTheme)
  const [mode, setModeState] = useState<Mode>(() => (localStorage.getItem('gitcontext.mode') as Mode) || 'hybrid')
  const [model, setModel] = useState('')
  const [live, setLive] = useState<Health | null>(null)
  const [apiUrl, setApi] = useState(getApiUrl())
  const [menu, setMenu] = useState(false)
  const route = useRoute()

  useEffect(() => { applyTheme(theme) }, [theme])
  useEffect(() => { loadDemo().then(setData, (e) => setErr(String(e))) }, [])
  useEffect(() => { if (data && !model) setModel(data.meta.llm) }, [data, model])
  const checkLive = useCallback(() => {
    const u = getApiUrl()
    setApi(u)
    if (!u) { setLive(null); return }
    health(u).then((h) => { setLive(h); setModel(h.llm) }, () => setLive(null))
  }, [])
  useEffect(checkLive, [checkLive])
  useEffect(() => { setMenu(false); document.querySelector('.main')?.scrollTo(0, 0) }, [route.view])

  const setMode = (m: Mode) => { setModeState(m); localStorage.setItem('gitcontext.mode', m) }

  if (err) return <div className="page"><h2>Couldn't load the demo data</h2><p className="muted">{err}</p></div>
  if (!data) return <div style={{ display: 'grid', placeItems: 'center', height: '100%' }}><div className="row muted"><Loader2 className="spin" size={18} /> Loading GitContext…</div></div>

  const View = VIEWS[route.view] ?? AskView
  return (
    <Ctx.Provider value={{ data, mode, setMode, model, apiUrl, live }}>
      <div className="app">
        <Header theme={theme} setTheme={setThemeState} onMenu={() => setMenu(!menu)} onLive={checkLive} setModel={setModel} />
        <div className="body">
          <Sidebar view={route.view in VIEWS ? route.view : 'ask'} open={menu} onNav={() => setMenu(false)} />
          <main className="main"><View key={route.view} /></main>
        </div>
      </div>
    </Ctx.Provider>
  )
}
