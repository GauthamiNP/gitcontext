export interface Theme { id: string; name: string; dark: boolean; swatch: [string, string, string] }

// The eight looks from the two concept boards.
export const THEMES: Theme[] = [
  { id: 'ocean', name: 'Ocean', dark: false, swatch: ['#1d4ed8', '#3b82f6', '#facc15'] },
  { id: 'sunset', name: 'Sunset', dark: false, swatch: ['#fb7185', '#fb923c', '#db2777'] },
  { id: 'mint', name: 'Mint', dark: false, swatch: ['#dcfce7', '#16a34a', '#15803d'] },
  { id: 'orchid', name: 'Orchid', dark: false, swatch: ['#7c3aed', '#e879f9', '#db2777'] },
  { id: 'midnight', name: 'Midnight', dark: true, swatch: ['#070d1a', '#111c33', '#22d3ee'] },
  { id: 'daylight', name: 'Daylight', dark: false, swatch: ['#ffffff', '#eef0ff', '#4f46e5'] },
  { id: 'terminal', name: 'Terminal', dark: true, swatch: ['#030703', '#0b170b', '#22c55e'] },
  { id: 'nebula', name: 'Nebula', dark: true, swatch: ['#0b0816', '#231a45', '#8b5cf6'] },
]

const KEY = 'gitcontext.theme'
export function initialTheme(): string {
  const saved = localStorage.getItem(KEY)
  if (saved && THEMES.some((t) => t.id === saved)) return saved
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'midnight' : 'ocean'
}
export function applyTheme(id: string) {
  document.documentElement.dataset.theme = id
  localStorage.setItem(KEY, id)
}
