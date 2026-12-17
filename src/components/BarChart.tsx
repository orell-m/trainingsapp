import { useState } from 'react'

export interface Bar {
  /** Ausführliche Beschriftung beim Antippen, z. B. "30. Nov. – 6. Dez.". */
  label: string
  /** Kurze Beschriftung unter dem Balken, z. B. "30.11.". */
  axis: string
  value: number
  /** Laufende Woche: volle Akzentfarbe; ohne Wert als gestrichelter Umriss. */
  current?: boolean
}

interface Props {
  title: string
  bars: Bar[]
  /** Formatiert einen Wert samt Einheit, z. B. "12 Sätze". */
  format: (v: number) => string
  /** Gestrichelte Linie für den Durchschnitt. */
  average?: number
  /** Weitere gestrichelte Hilfslinien, z. B. Zielbereich. */
  guides?: number[]
  /** Beschriftung über den Balken; ohne Angabe auf eine Nachkommastelle gerundet. */
  valueLabel?: (v: number) => string
  /** Überschrift nicht anzeigen, wenn die umgebende Karte sie schon trägt (bleibt für Screenreader im SVG). */
  hideTitle?: boolean
}

const W = 320
const H = 170
const PAD = { l: 8, r: 8, t: 22, b: 24 }

/** Balkendiagramm ohne Achse: Werte stehen über den Balken, Antippen wählt einen Balken. */
export function BarChart({ title, bars, format, average, guides = [], valueLabel, hideTitle }: Props) {
  const [picked, setPicked] = useState<number | null>(null)
  const sel = Math.min(picked ?? bars.length - 1, bars.length - 1)
  const cur = bars[sel]

  const max = Math.max(1, ...bars.map((b) => b.value), average ?? 0, ...guides)
  const top = max * 1.12
  const slot = (W - PAD.l - PAD.r) / bars.length
  const bw = Math.max(3, Math.min(30, slot * 0.68))
  const y = (v: number) => PAD.t + (1 - v / top) * (H - PAD.t - PAD.b)
  const base = H - PAD.b
  // Bei vielen Wochen nur jede zweite bzw. vierte Datumsangabe; die letzte bleibt immer stehen.
  const every = bars.length <= 8 ? 1 : bars.length <= 14 ? 2 : 4
  const showAxis = (i: number) => (bars.length - 1 - i) % every === 0
  // Ab 15 Balken überlappen die Zahlen; dann nur den gewählten Balken beschriften (sein Wert steht auch oben).
  const dense = bars.length > 14
  const valueSize = dense ? 9 : 11

  return (
    <section className="chart">
      {!hideTitle && <h4>{title}</h4>}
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
        <line x1={PAD.l} x2={W - PAD.r} y1={base} y2={base} className="chart-base" />
        {guides.map((g) => (
          <g key={g}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(g)} y2={y(g)} className="chart-dash guide" />
            <text x={W - PAD.r} y={y(g) - 3} textAnchor="end" className="chart-axis">
              {g}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const x = PAD.l + slot * i + (slot - bw) / 2
          const empty = b.value <= 0
          const h = empty ? 0 : Math.max(2, base - y(b.value))
          return (
            <g key={i}>
              {empty && b.current ? (
                <rect x={x} y={base - 22} width={bw} height={22} rx={3} className="bar-empty" />
              ) : (
                <rect
                  x={x}
                  y={base - h}
                  width={bw}
                  height={h}
                  rx={3}
                  className={`bar${b.current ? ' current' : ''}${i === sel ? ' sel' : ''}`}
                />
              )}
              {!empty && (!dense || i === sel) && (
                <text x={x + bw / 2} y={base - h - 4} textAnchor="middle" className="bar-value" fontSize={valueSize}>
                  {valueLabel ? valueLabel(b.value) : Math.round(b.value * 10) / 10}
                </text>
              )}
              {showAxis(i) && (
                <text x={x + bw / 2} y={H - 8} textAnchor="middle" className="chart-axis">
                  {b.axis}
                </text>
              )}
            </g>
          )
        })}
        {average != null && average > 0 && (
          <g>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(average)} y2={y(average)} className="chart-dash avg" />
            <text x={PAD.l} y={y(average) - 3} className="chart-axis avg-label">
              Ø {Math.round(average * 10) / 10}
            </text>
          </g>
        )}
      </svg>
    </section>
  )
}
