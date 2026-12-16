import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// onnxruntime-web references its WebGPU (asyncify) build, which Vite would copy
// into dist (27 MB). We only use the plain WASM build served from public/ort/.
const dropUnusedOrt = (): Plugin => ({
  name: 'drop-unused-ort',
  generateBundle(_, bundle) {
    for (const k of Object.keys(bundle)) if (/ort-wasm.*\.(wasm|mjs)$/.test(k)) delete bundle[k]
  },
})

// Relative base so the build works on GitHub Pages (/<repo>/) and any static host.
export default defineConfig({
  base: './',
  plugins: [react(), dropUnusedOrt()],
  build: { chunkSizeWarningLimit: 700 },
})
