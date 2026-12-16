export type Mode = 'dense' | 'bm25' | 'hybrid' | 'rerank'
export const MODES: Mode[] = ['hybrid', 'dense', 'bm25', 'rerank']

export interface Chunk {
  id: string
  file: string
  type: string // module | class | method | function | commit | pr | issue
  symbol: string
  start: number
  end: number
  text: string
  commit: string
  author: string | null
  date: string
  message: string | null
  url?: string | null
  pr?: number | null
}

export interface Hit {
  id: string
  score: number
}

export interface Citation {
  n: number
  kind: string
  url: string | null
  file_path: string
  symbol: string
  start_line: number
  end_line: number
  commit: string | null
  author: string | null
  last_modified: string | null
  id?: string | null
}

export interface Answer {
  question: string
  answer: string
  citations: Citation[]
  invalid_citations: number[]
  inferred_citations: boolean
  sources: Citation[]
  model: string
  mode: string
  scope?: string
  timing_ms: { retrieve: number; generate: number; total: number }
}

export interface GoldRow {
  q: string
  file: string
  symbols: string[]
  modes: Record<Mode, { ms: number; rank: number | null; hits: Hit[] }>
}

export interface EvalRow {
  mode: Mode
  r1: number
  r5: number
  file5: number
  mrr: number
  p50: number
  p95: number
}

export interface Meta {
  repo: string
  repo_url: string
  indexed_at_commit: string
  indexed_at_date: string
  files: number
  code_chunks: number
  chunk_types: Record<string, number>
  history_chunks: number
  pr_linked_commits: number
  embed_model: string
  rerank_model: string
  llm: string
  generated_at: string
  eval: { retrieval: EvalRow[]; answers: { metric: string; value: string }[] }
  activity: {
    commits: number
    merge_commits: number
    contributors: number
    releases: number
    prs_referenced: number
    first_commit: string
    last_commit: string
    by_month: { month: string; commits: number }[]
    by_year: { year: string; commits: number }[]
    top_authors: { name: string; commits: number }[]
  }
}

export interface IndexData {
  chunks: Chunk[]
  bm25: { k1: number; b: number; avgdl: number; idf: Record<string, number>; doc_len: number[] }
  dense: { model: string; dim: number; query_prefix: string; scale: number; int8: string }
}

export interface SearchResult {
  chunk: Chunk
  score: number
}
