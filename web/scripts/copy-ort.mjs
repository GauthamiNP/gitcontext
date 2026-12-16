// Serve the ONNX Runtime WebAssembly files from our own origin instead of a CDN.
import { cpSync, mkdirSync } from 'node:fs'
const src = new URL('../node_modules/onnxruntime-web/dist/', import.meta.url)
const dst = new URL('../public/ort/', import.meta.url)
mkdirSync(dst, { recursive: true })
for (const f of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'])
  cpSync(new URL(f, src), new URL(f, dst))
console.log('copied onnxruntime-web wasm to public/ort/')
