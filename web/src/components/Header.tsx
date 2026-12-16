import { useState } from 'react'
import { ChevronDown, Menu, Palette, PlugZap, Settings } from 'lucide-react'
import { Github, Logo } from './Icons'
import { MODE_INFO, useApp, GH } from '../lib/store'
import { MODES, type Mode } from '../lib/types'
import { THEMES } from '../lib/theme'
import { getApiUrl, health, setApiUrl } from '../lib/api'

export function Header({ theme, setTheme, onMenu, onLive, setModel }: {
  theme: string; setTheme: (t: string) => void; onMenu: () => void; onLive: () => void; setModel: (m: string) => void
}) {
  const { mode, setMode, live, data, model } = useApp()
  const [pop, setPop] = useState<'theme' | 'live' | null>(null)
  const models = live ? [live.llm, 'qwen2.5-coder:7b', 'llama3.2:3b'].filter((m, i, a) => a.indexOf(m) === i) : [data.meta.llm]
  return (
    <header className="header">
      <button className="iconbtn menu-toggle" onClick={onMenu} aria-label="Menu"><Menu size={20} /></button>
      <a className="brand" href="#/ask"><Logo /><span className="word">GitContext</span></a>
      <label className="hctl hide-sm" title="Indexed repository">
        <Github size={15} />
        <select value={data.meta.repo} onChange={() => {}} aria-label="Repository">
          <option>{data.meta.repo}</option>
        </select>
        <ChevronDown size={14} className="chev" />
      </label>
      <label className="hctl hide-md" title="Answer model (runs locally via Ollama)">
        <span className="lbl">Model</span>
        <select value={model} onChange={(e) => setModel(e.target.value)} aria-label="Model">
          {models.map((m) => <option key={m} value={m}>{m} (local)</option>)}
        </select>
        <ChevronDown size={14} className="chev" />
      </label>
      <label className="hctl" title={MODE_INFO[mode].blurb}>
        <span className="lbl hide-sm">Search</span>
        <select value={mode} onChange={(e) => setMode(e.target.value as Mode)} aria-label="Search mode">
          {MODES.map((m) => <option key={m} value={m}>{MODE_INFO[m].name}</option>)}
        </select>
        <ChevronDown size={14} className="chev" />
      </label>
      <span className="spacer" />
      <button className={`pill ${live ? 'live' : ''} hide-sm`} style={{ border: 0, height: 26 }} onClick={() => setPop(pop === 'live' ? null : 'live')}
        title={live ? 'Connected to your local GitContext API' : 'Static demo: precomputed answers + real in-browser search'}>
        <span className="dot" />{live ? 'Live · local API' : 'Demo mode'}
      </button>
      <div style={{ position: 'relative' }}>
        <button className="iconbtn" onClick={() => setPop(pop === 'theme' ? null : 'theme')} aria-label="Theme" title="Theme"><Palette size={18} /></button>
        {pop === 'theme' && (
          <>
            <div className="backdrop" onClick={() => setPop(null)} />
            <div className="pop">
              <div style={{ fontWeight: 700, marginBottom: 10 }}>Workspace theme</div>
              <div className="swatches">
                {THEMES.map((t) => (
                  <button key={t.id} className={`swatch ${theme === t.id ? 'on' : ''}`} onClick={() => setTheme(t.id)}>
                    <i style={{ background: `linear-gradient(135deg, ${t.swatch[0]} 0 45%, ${t.swatch[1]} 45% 75%, ${t.swatch[2]} 75%)` }} />
                    {t.name}<span className="faint small" style={{ marginLeft: 'auto' }}>{t.dark ? 'dark' : 'light'}</span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
      <div style={{ position: 'relative' }}>
        <button className="iconbtn" onClick={() => setPop(pop === 'live' ? null : 'live')} aria-label="Settings" title="Connect your local backend"><Settings size={18} /></button>
        {pop === 'live' && <LivePop onClose={() => setPop(null)} onChange={onLive} />}
      </div>
      <a className="iconbtn hide-sm" href={GH} target="_blank" rel="noreferrer" title="Source on GitHub" style={{ color: 'inherit' }}><Github size={18} /></a>
    </header>
  )
}

function LivePop({ onClose, onChange }: { onClose: () => void; onChange: () => void }) {
  const { live } = useApp()
  const [url, setUrl] = useState(getApiUrl() || 'http://localhost:8000')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const connect = async () => {
    setBusy(true); setMsg(null)
    try {
      const h = await health(url.replace(/\/$/, ''))
      setApiUrl(url)
      setMsg(`Connected: ${h.chunks.toLocaleString()} chunks, LLM ${h.llm}`)
      onChange()
    } catch (e) {
      setMsg(`Couldn't reach ${url}/health (${(e as Error).message}). Is uvicorn running?`)
    } finally { setBusy(false) }
  }
  return (
    <>
      <div className="backdrop" onClick={onClose} />
      <div className="pop">
        <div className="row" style={{ fontWeight: 700 }}><PlugZap size={16} /> Live mode</div>
        <p className="muted small" style={{ margin: '6px 0 0' }}>
          The public demo is static: answers were pre-generated, search runs in your browser.
          Running GitContext yourself? Point this at your API to ask anything with your local LLM.
        </p>
        <div className="field">
          <label className="small faint" htmlFor="api">FastAPI URL</label>
          <input id="api" value={url} onChange={(e) => setUrl(e.target.value)} />
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary sm" onClick={connect} disabled={busy}>{busy ? 'Checking…' : 'Connect'}</button>
          {live && <button className="btn sm" onClick={() => { setApiUrl(''); onChange(); setMsg('Back to demo mode') }}>Use demo data</button>}
          <a className="small" href="#/about" onClick={onClose} style={{ marginLeft: 'auto' }}>How to run it</a>
        </div>
        {msg && <div className="small" style={{ marginTop: 8 }}>{msg}</div>}
      </div>
    </>
  )
}
