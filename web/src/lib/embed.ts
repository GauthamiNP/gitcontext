// Query embeddings in the browser: the same BAAI/bge-small-en-v1.5 model the
// Python indexer uses (ONNX, 8-bit), run with transformers.js. Loaded lazily,
// cached by the browser after the first visit.
type Extractor = (t: string, o: object) => Promise<{ data: Float32Array }>

let loading: Promise<Extractor> | null = null
export type Progress = { status: string; loaded: number; total: number }

export function loadEmbedder(onProgress?: (p: Progress) => void): Promise<Extractor> {
  if (!loading) {
    loading = (async () => {
      const { pipeline, env } = await import('@huggingface/transformers')
      env.allowLocalModels = false
      const base = import.meta.env.BASE_URL
      const wasm = env.backends.onnx.wasm
      if (wasm) wasm.wasmPaths = { mjs: `${base}ort/ort-wasm-simd-threaded.mjs`, wasm: `${base}ort/ort-wasm-simd-threaded.wasm` }
      const files = new Map<string, { loaded: number; total: number }>()
      const ext = await pipeline('feature-extraction', 'Xenova/bge-small-en-v1.5', {
        dtype: 'q8',
        progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
          if (p.file && p.total) files.set(p.file, { loaded: p.loaded ?? 0, total: p.total })
          let loaded = 0, total = 0
          files.forEach((f) => { loaded += f.loaded; total += f.total })
          onProgress?.({ status: p.status, loaded, total })
        },
      })
      return ext as unknown as Extractor
    })()
    loading.catch(() => { loading = null })
  }
  return loading
}

export const embedderReady = { value: false }

export async function embedQuery(prefix: string, q: string, onProgress?: (p: Progress) => void) {
  const ext = await loadEmbedder(onProgress)
  embedderReady.value = true
  const out = await ext(prefix + q, { pooling: 'cls', normalize: true })
  return out.data as Float32Array
}
