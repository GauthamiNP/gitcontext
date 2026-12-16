import { useState } from 'react'

interface Datum { label: string; value: number; tip?: string; highlight?: boolean }

function useTip() {
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null)
  const el = tip && <div className="tip" style={{ left: tip.x + 12, top: tip.y - 34 }}>{tip.text}</div>
  return { setTip, el }
}

function niceMax(v: number) {
  const p = 10 ** Math.floor(Math.log10(v || 1))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p
  return 10 * p
}

/** Vertical bars: one series, recessive grid, hover tooltip, optional value labels. */
export function Bars({ data, height = 220, format = (v: number) => String(v), labelEvery = 1, showValues = false, max, ariaLabel }: {
  data: Datum[]; height?: number; format?: (v: number) => string; labelEvery?: number; showValues?: boolean; max?: number; ariaLabel: string
}) {
  const { setTip, el } = useTip()
  const W = 640, H = height, pl = 40, pr = 8, pt = showValues ? 22 : 10, pb = 26
  const top = max ?? niceMax(Math.max(...data.map((d) => d.value)))
  const bw = (W - pl - pr) / data.length
  const y = (v: number) => pt + (H - pt - pb) * (1 - v / top)
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * top)
  return (
    <>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
        <g className="grid">{ticks.map((t) => <line key={t} x1={pl} x2={W - pr} y1={y(t)} y2={y(t)} />)}</g>
        <g className="axis">
          {ticks.map((t) => <text key={t} x={pl - 6} y={y(t) + 4} textAnchor="end">{format(t)}</text>)}
          {data.map((d, i) => i % labelEvery === 0 && (
            <text key={d.label} x={pl + bw * i + bw / 2} y={H - 8} textAnchor="middle">{d.label}</text>
          ))}
        </g>
        {data.map((d, i) => {
          const x = pl + bw * i + Math.max(1, bw * 0.15), w = Math.max(2, bw * 0.7)
          const h = Math.max(0, H - pb - y(d.value))
          return (
            <g key={d.label}>
              <path className={`bar ${d.highlight === false ? 'dim' : ''}`}
                d={h > 0 ? roundTop(x, y(d.value), w, h, Math.min(4, w / 2, h)) : ''} />
              {showValues && <text className="val" x={x + w / 2} y={y(d.value) - 6} textAnchor="middle">{format(d.value)}</text>}
              <rect x={pl + bw * i} y={pt} width={bw} height={H - pt - pb} fill="transparent"
                onMouseMove={(e) => setTip({ x: e.clientX, y: e.clientY, text: d.tip ?? `${d.label}: ${format(d.value)}` })}
                onMouseLeave={() => setTip(null)} />
            </g>
          )
        })}
      </svg>
      {el}
    </>
  )
}

/** Horizontal bars with direct labels; good for comparing four modes. */
export function HBars({ data, format = (v: number) => String(v), max, log = false, ariaLabel }: {
  data: Datum[]; format?: (v: number) => string; max?: number; log?: boolean; ariaLabel: string
}) {
  const { setTip, el } = useTip()
  const row = 34, W = 520, pl = 70, pr = 70
  const H = data.length * row + 6
  const top = max ?? Math.max(...data.map((d) => d.value))
  const scale = (v: number) => (log ? Math.log10(1 + v) / Math.log10(1 + top) : v / top) * (W - pl - pr)
  return (
    <>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
        {data.map((d, i) => {
          const w = Math.max(3, scale(d.value))
          const yy = i * row + 8
          return (
            <g key={d.label}
              onMouseMove={(e) => setTip({ x: e.clientX, y: e.clientY, text: d.tip ?? `${d.label}: ${format(d.value)}` })}
              onMouseLeave={() => setTip(null)}>
              <text className="lab" x={pl - 10} y={yy + 15} textAnchor="end">{d.label}</text>
              <path className={`bar ${d.highlight === false ? 'dim' : ''}`} d={roundRight(pl, yy, w, 20, 4)} />
              <text className="val" x={pl + w + 8} y={yy + 15}>{format(d.value)}</text>
              <rect x={0} y={yy - 4} width={W} height={row} fill="transparent" />
            </g>
          )
        })}
      </svg>
      {el}
    </>
  )
}

const roundTop = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
const roundRight = (x: number, y: number, w: number, h: number, r: number) => {
  r = Math.min(r, w / 2)
  return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`
}
