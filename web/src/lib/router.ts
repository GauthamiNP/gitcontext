import { useEffect, useState } from 'react'

// Tiny hash router so every view (and question) has a shareable link,
// and the static build works on GitHub Pages without server rewrites.
export interface Route { view: string; params: URLSearchParams; path: string }

function parse(): Route {
  const h = location.hash.replace(/^#\/?/, '')
  const [p, q = ''] = h.split('?')
  const [view = 'ask', ...rest] = p.split('/')
  return { view: view || 'ask', path: decodeURIComponent(rest.join('/')), params: new URLSearchParams(q) }
}

export function useRoute(): Route {
  const [r, setR] = useState(parse)
  useEffect(() => {
    const on = () => setR(parse())
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return r
}

export function href(view: string, path = '', params: Record<string, string | number | undefined> = {}) {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v))
  const qs = q.toString()
  return `#/${view}${path ? '/' + path.split('/').map(encodeURIComponent).join('/') : ''}${qs ? '?' + qs : ''}`
}

export const go = (view: string, path = '', params: Record<string, string | number | undefined> = {}) => {
  location.hash = href(view, path, params)
}
