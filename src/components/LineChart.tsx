import { LOCALE, t } from '../i18n'
import { useState } from 'react'
import { niceStep } from '../chartUtils'
import { fmtFixed1 } from '../utils'

export interface ChartPoint {
  /** Zeitpunkt (ms). */
  t: number
  v: number
}

interface Props {
  title: string
  points: ChartPoint[]
  /** Formatiert einen Wert samt Einheit, z. B. "116.7 kg". */
  format: (v: number) => string
  /** Die Punkte sind Wochenmittel statt einzelne Trainings. */
  weekly?: boolean
}

/** Ausgleichsgerade (kleinste Quadrate) durch die Punkte; null, wenn alle am selben Zeitpunkt liegen. */
function trendLine(points: ChartPoint[]): ((t: number) => number) | null {
  const n = points.length
  const mt = points.reduce((a, q) => a + q.t, 0) / n
  const mv = points.reduce((a, q) => a + q.v, 0) / n
  const sxx = points.reduce((a, q) => a + (q.t - mt) ** 2, 0)
  if (sxx === 0) return null
  const slope = points.reduce((a, q) => a + (q.t - mt) * (q.v - mv), 0) / sxx
  return (t) => mv + slope * (t - mt)
}

const W = 320
const H = 170
const PAD = { l: 44, r: 12, t: 12, b: 24 }

const dateFmt = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: '2-digit' })
const shortFmt = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' })

/** Liniendiagramm über die Zeit: Antippen/Überfahren wählt einen Punkt, der Wert steht darüber. */
export function LineChart({ title, points, format, weekly }: Props) {
  const [picked, setPicked] = useState<number | null>(null)
  const sel = Math.min(picked ?? points.length - 1, points.length - 1)
  const p = points[sel]

  if (points.length < 2) {
    return (
      <section className="chart">
        <h4>{title}</h4>
        <p className="muted">
          {points.length === 1
            ? `${
                weekly ? t('Eine Woche: {value}.', { value: format(points[0].v) }) : t('Ein Training: {value}.', { value: format(points[0].v) })
              } `
            : ''}
          {weekly
            ? t('Zu wenig Daten für ein Diagramm (mindestens zwei Wochen mit Werten im Zeitraum).')
            : t('Zu wenig Daten für ein Diagramm (mindestens zwei Trainings im Zeitraum).')}
        </p>
      </section>
    )
  }

  const latest = { title, n: points.length, value: format(points[points.length - 1].v) }
  const summary = weekly ? t('{title}: {n} Wochen, zuletzt {value}', latest) : t('{title}: {n} Trainings, zuletzt {value}', latest)
  const trend = trendLine(points)
  const vs = points.map((x) => x.v)
  let lo = Math.min(...vs)
  let hi = Math.max(...vs)
  const pad = (hi - lo) * 0.1 || Math.max(1, hi * 0.05)
  lo -= pad
  hi += pad
  const t0 = points[0].t
  const t1 = points[points.length - 1].t
  // Die Trendlinie soll im Diagramm bleiben, auch wenn sie über die Messwerte hinausläuft.
  if (trend) {
    lo = Math.min(lo, trend(t0), trend(t1))
    hi = Math.max(hi, trend(t0), trend(t1))
  }
  const x = (t: number) => PAD.l + ((t - t0) / (t1 - t0 || 1)) * (W - PAD.l - PAD.r)
  const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b)
  const step = niceStep(hi - lo, 3)
  const ticks: number[] = []
  for (let tv = Math.ceil(lo / step) * step; tv <= hi; tv += step) ticks.push(Math.round(tv * 1000) / 1000)
  const path = points.map((q, i) => `${i ? 'L' : 'M'}${x(q.t).toFixed(1)} ${y(q.v).toFixed(1)}`).join(' ')

  const pick = (clientX: number, rect: DOMRect) => {
    const px = ((clientX - rect.left) / rect.width) * W
    let best = 0
    points.forEach((q, i) => {
      if (Math.abs(x(q.t) - px) < Math.abs(x(points[best].t) - px)) best = i
    })
    setPicked(best)
  }

  return (
    <section className="chart">
      <h4>{title}</h4>
      <div className="chart-readout">
        <strong>{format(p.v)}</strong>
        <span>{dateFmt.format(p.t)}</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={summary}
        onPointerDown={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
        onPointerMove={(e) => e.buttons || e.pointerType === 'mouse' ? pick(e.clientX, e.currentTarget.getBoundingClientRect()) : undefined}
      >
        {ticks.map((tv) => (
          <g key={tv}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(tv)} y2={y(tv)} className="chart-grid" />
            <text x={PAD.l - 6} y={y(tv) + 4} textAnchor="end" className="chart-axis">
              {weekly ? fmtFixed1(tv) : tv}
            </text>
          </g>
        ))}
        <text x={PAD.l} y={H - 6} className="chart-axis">
          {shortFmt.format(t0)}
        </text>
        <text x={W - PAD.r} y={H - 6} textAnchor="end" className="chart-axis">
          {shortFmt.format(t1)}
        </text>
        <line x1={x(p.t)} x2={x(p.t)} y1={PAD.t} y2={H - PAD.b} className="chart-cross" />
        {trend && (
          <line
            x1={x(t0)}
            x2={x(t1)}
            y1={y(trend(t0))}
            y2={y(trend(t1))}
            className="chart-trend"
            aria-label={t('Trendlinie')}
          />
        )}
        <path d={path} className="chart-line" />
        {points.map((q, i) => (
          <circle key={i} cx={x(q.t)} cy={y(q.v)} r={i === sel ? 5 : 3} className={i === sel ? 'chart-dot sel' : 'chart-dot'} />
        ))}
      </svg>
      {trend && (
        <p className="chart-legend">
          <i className="chart-trend-swatch" /> {t('Trend (lineare Regression)')}
        </p>
      )}
    </section>
  )
}
