import { useState } from 'react'
import { niceStep } from '../chartUtils'

export interface Bar {
  /** Beschriftung des Balkens beim Antippen, z. B. "30. Nov. – 6. Dez.". */
  label: string
  value: number
}

interface Props {
  title: string
  bars: Bar[]
  /** Formatiert einen Wert samt Einheit, z. B. "12 Sätze". */
  format: (v: number) => string
}

const W = 320
const H = 150
const PAD = { l: 32, r: 8, t: 10, b: 22 }

/** Balkendiagramm: Antippen wählt einen Balken, Wert und Zeitraum stehen darüber. */
export function BarChart({ title, bars, format }: Props) {
  const [picked, setPicked] = useState<number | null>(null)
  const sel = Math.min(picked ?? bars.length - 1, bars.length - 1)
  const cur = bars[sel]

  const max = Math.max(1, ...bars.map((b) => b.value))
  const step = niceStep(max, 3)
  const top = Math.ceil(max / step) * step
  const ticks: number[] = []
  for (let v = 0; v <= top + 1e-9; v += step) ticks.push(Math.round(v * 1000) / 1000)

  const slot = (W - PAD.l - PAD.r) / bars.length
  const y = (v: number) => PAD.t + (1 - v / top) * (H - PAD.t - PAD.b)

  return (
    <section className="chart">
      <h4>{title}</h4>
      <div className="chart-readout">
        <strong>{format(cur.value)}</strong>
        <span>{cur.label}</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${title}: ${bars.map((b) => b.value).join(', ')}`}
        onPointerDown={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const px = ((e.clientX - r.left) / r.width) * W
          setPicked(Math.max(0, Math.min(bars.length - 1, Math.floor((px - PAD.l) / slot))))
        }}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} className="chart-grid" />
            <text x={PAD.l - 6} y={y(v) + 4} textAnchor="end" className="chart-axis">
              {v}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const w = Math.max(2, slot * 0.7)
          const x = PAD.l + slot * i + (slot - w) / 2
          return (
            <rect
              key={i}
              x={x}
              y={y(b.value)}
              width={w}
              height={Math.max(0, H - PAD.b - y(b.value))}
              rx={2}
              className={i === sel ? 'bar sel' : 'bar'}
            />
          )
        })}
        <text x={PAD.l} y={H - 6} className="chart-axis">
          älter
        </text>
        <text x={W - PAD.r} y={H - 6} textAnchor="end" className="chart-axis">
          neuer
        </text>
      </svg>
    </section>
  )
}
