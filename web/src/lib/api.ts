// Optional live mode: talk to the FastAPI backend (uvicorn api.main:app) running locally.
import type { Answer, Citation, Mode } from './types'

const KEY = 'gitcontext.api'
export const getApiUrl = () => localStorage.getItem(KEY) ?? ''
export const setApiUrl = (u: string) => (u ? localStorage.setItem(KEY, u.replace(/\/$/, '')) : localStorage.removeItem(KEY))

export interface Health {
  status: string
  chunks: number
  indexed_at_commit: string
  embed_model: string
  llm: string
  stale?: boolean | string
  commits_behind?: number
}

async function call<T>(base: string, path: string, body?: object, timeoutMs = 240000): Promise<T> {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), timeoutMs)
  try {
    const r = await fetch(base + path, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctl.signal,
    })
    if (!r.ok) {
      const d = await r.json().catch(() => ({}))
      throw new Error(d.detail ?? `HTTP ${r.status}`)
    }
    return (await r.json()) as T
  } finally {
    clearTimeout(t)
  }
}

export const health = (base: string) => call<Health>(base, '/health', undefined, 5000)
export const liveAsk = (base: string, question: string, mode: Mode, model?: string) =>
  call<Answer>(base, '/ask', { question, mode, ...(model ? { model } : {}) })
export const liveSearch = (base: string, query: string, mode: Mode, k = 5) =>
  call<{ took_ms: number; results: (Citation & { score: number; text: string })[] }>(base, '/search', { query, mode, k })
