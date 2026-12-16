// In-browser port of gitcontext/retrieve: the same code-aware tokenizer,
// BM25Okapi scoring (with the exact IDF table exported from Python),
// cosine search over the same bge-small vectors, and Reciprocal Rank Fusion.
import type { Chunk, IndexData, Mode, SearchResult } from './types'

const WORD = /[A-Za-z_][A-Za-z0-9_]*|\d+/g
const CAMEL = /[A-Z]+(?=[A-Z][a-z])|[A-Z]?[a-z]+|[A-Z]+|\d+/g
const STOP = new Set(['the', 'a', 'an', 'is', 'are', 'of', 'to', 'in', 'and', 'or', 'for', 'on',
  'how', 'what', 'where', 'does', 'do', 'which', 'when', 'why', 'it', 'this',
  'self', 'def', 'return', 'if', 'else', 'none', 'import', 'from', 'file'])

export function tokenize(text: string): string[] {
  const out: string[] = []
  for (const w of text.match(WORD) ?? []) {
    const lw = w.toLowerCase()
    if (STOP.has(lw)) continue
    out.push(lw)
    const parts = w.split('_').flatMap((s) => (s.match(CAMEL) ?? []).map((p) => p.toLowerCase()))
    if (parts.length > 1) out.push(...parts.filter((p) => !STOP.has(p) && p.length > 1))
  }
  return out
}

// "why was / when did / which PR ..." questions go to commit history in the real system.
const HISTORY_CUES = /\b(why (was|were|did)|when (was|were|did)|who (added|wrote|changed|introduced)|which (commit|pr|pull request|version)|commits?|pull requests?|prs?|issues? ?#?\d*|changelog|history|introduced|regression|reverted|cve|ghsa|security (fix|advisory))\b/i
export const routesToHistory = (q: string) => HISTORY_CUES.test(q)

export class SearchIndex {
  chunks: Chunk[]
  private tf: Map<string, number>[]
  private idf: Record<string, number>
  private docLen: number[]
  private avgdl: number
  private k1: number
  private b: number
  private vecs: Int8Array
  readonly dim: number
  readonly prefix: string
  byId: Map<string, Chunk>

  constructor(d: IndexData) {
    this.chunks = d.chunks
    this.byId = new Map(d.chunks.map((c) => [c.id, c]))
    this.idf = d.bm25.idf
    this.avgdl = d.bm25.avgdl
    this.k1 = d.bm25.k1
    this.b = d.bm25.b
    this.docLen = d.bm25.doc_len
    this.tf = d.chunks.map((c) => {
      const m = new Map<string, number>()
      for (const t of tokenize(`${c.symbol} ${c.symbol} ${c.file} ${c.text}`)) m.set(t, (m.get(t) ?? 0) + 1)
      return m
    })
    const bin = atob(d.dense.int8)
    this.vecs = new Int8Array(bin.length)
    for (let i = 0; i < bin.length; i++) this.vecs[i] = (bin.charCodeAt(i) << 24) >> 24
    this.dim = d.dense.dim
    this.prefix = d.dense.query_prefix
  }

  bm25(query: string, k = 5): SearchResult[] {
    const q = tokenize(query)
    const scores = this.chunks.map((_, i) => {
      let s = 0
      const tf = this.tf[i]
      const norm = this.k1 * (1 - this.b + (this.b * this.docLen[i]) / this.avgdl)
      for (const t of q) {
        const f = tf.get(t) ?? 0
        if (f) s += (this.idf[t] ?? 0) * ((f * (this.k1 + 1)) / (f + norm))
      }
      return s
    })
    return topK(scores, k).filter((r) => r.score > 0).map((r) => ({ chunk: this.chunks[r.i], score: r.score }))
  }

  dense(qvec: Float32Array, k = 5): SearchResult[] {
    const n = this.chunks.length
    const scores = new Array<number>(n)
    let qn = 0
    for (let j = 0; j < this.dim; j++) qn += qvec[j] * qvec[j]
    qn = Math.sqrt(qn) || 1
    for (let i = 0; i < n; i++) {
      let dot = 0, vn = 0
      const o = i * this.dim
      for (let j = 0; j < this.dim; j++) {
        const v = this.vecs[o + j]
        dot += v * qvec[j]
        vn += v * v
      }
      scores[i] = dot / (Math.sqrt(vn) * qn)
    }
    return topK(scores, k).map((r) => ({ chunk: this.chunks[r.i], score: r.score }))
  }

  hybrid(query: string, qvec: Float32Array, k = 5, candidates = 30): SearchResult[] {
    return rrf([this.dense(qvec, candidates), this.bm25(query, candidates)]).slice(0, k)
  }

  search(mode: Mode, query: string, qvec: Float32Array | null, k = 5): SearchResult[] {
    if (mode === 'bm25') return this.bm25(query, k)
    if (!qvec) throw new Error('dense vector needed')
    if (mode === 'dense') return this.dense(qvec, k)
    return this.hybrid(query, qvec, k)
  }
}

function topK(scores: number[], k: number) {
  return scores
    .map((score, i) => ({ score, i }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
}

export function rrf(rankings: SearchResult[][], k = 60): SearchResult[] {
  const fused = new Map<string, number>()
  const byId = new Map<string, SearchResult['chunk']>()
  for (const ranking of rankings)
    ranking.forEach((r, rank) => {
      fused.set(r.chunk.id, (fused.get(r.chunk.id) ?? 0) + 1 / (k + rank + 1))
      if (!byId.has(r.chunk.id)) byId.set(r.chunk.id, r.chunk)
    })
  return [...fused.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, score]) => ({ chunk: byId.get(id)!, score }))
}
