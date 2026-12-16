import type { Answer, Chunk, GoldRow, IndexData, Meta } from './types'
import { SearchIndex } from './search'

const url = (f: string) => `${import.meta.env.BASE_URL}demo/${f}`
async function get<T>(f: string): Promise<T> {
  const r = await fetch(url(f))
  if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`)
  return r.json() as Promise<T>
}

export interface DemoData {
  meta: Meta
  index: SearchIndex
  files: Record<string, string>
  gold: GoldRow[]
  answers: Answer[]
  history: Record<string, Chunk>
  chunk: (id: string | null | undefined) => Chunk | undefined
}

export async function loadDemo(): Promise<DemoData> {
  const [meta, idx, files, gold, answers, history] = await Promise.all([
    get<Meta>('meta.json'), get<IndexData>('index.json'), get<Record<string, string>>('files.json'),
    get<GoldRow[]>('gold.json'), get<Answer[]>('answers.json'), get<Record<string, Chunk>>('history.json'),
  ])
  const index = new SearchIndex(idx)
  return {
    meta, index, files, gold, answers, history,
    chunk: (id) => (id ? index.byId.get(id) ?? history[id] : undefined),
  }
}
