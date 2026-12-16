import { createContext, useContext } from 'react'
import type { DemoData } from './data'
import type { Health } from './api'
import type { Mode } from './types'

export interface AppState {
  data: DemoData
  mode: Mode
  setMode: (m: Mode) => void
  model: string
  apiUrl: string
  live: Health | null // non-null when the local backend answered /health
}

export const Ctx = createContext<AppState>(null as unknown as AppState)
export const useApp = () => useContext(Ctx)

export const MODE_INFO: Record<Mode, { name: string; blurb: string }> = {
  hybrid: { name: 'Hybrid', blurb: 'Dense + BM25 fused with Reciprocal Rank Fusion' },
  dense: { name: 'Semantic', blurb: 'bge-small embeddings, cosine similarity' },
  bm25: { name: 'Keyword', blurb: 'BM25 with a code-aware tokenizer' },
  rerank: { name: 'Rerank', blurb: 'Hybrid top-30 re-scored by a cross-encoder' },
}

export const GH = 'https://github.com/GauthamiNP/gitcontext'
export const ghBlob = (commit: string, file: string, a?: number, b?: number) =>
  `https://github.com/psf/requests/blob/${commit}/${file}${a ? `#L${a}${b && b !== a ? `-L${b}` : ''}` : ''}`

export const fmt = (n: number) => n.toLocaleString('en-US')
export const fmtK = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n))
