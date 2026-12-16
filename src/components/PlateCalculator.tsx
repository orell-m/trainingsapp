import { t } from '../i18n'
import type { WeightUnit } from '../types'
import { fmtNum } from '../utils'
import { type BarType, barWeight, calcPlates } from '../weights'

// Farben in Anlehnung an Wettkampfscheiben.
const PLATE_STYLE: Record<number, { color: string; height: number }> = {
  25: { color: '#e5484d', height: 100 },
  20: { color: '#3b82f6', height: 100 },
  15: { color: '#eab308', height: 90 },
  10: { color: '#22c55e', height: 78 },
  5: { color: '#f5f5f5', height: 62 },
  2.5: { color: '#222', height: 52 },
  1.25: { color: '#a3a3a3', height: 44 },
  45: { color: '#3b82f6', height: 100 },
  35: { color: '#eab308', height: 92 },
}

interface Props {
  /** Gewicht in der Anzeigeeinheit. */
  total: number | null
  unit: WeightUnit
  bar: BarType
  onClose: () => void
}

/** Zeigt, welche Scheiben pro Seite aufgelegt werden müssen. */
export function PlateCalculator({ total, unit, bar, onClose }: Props) {
  const result = total != null ? calcPlates(total, bar, unit) : null
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-group plate-calc">
          <div className="sheet-title">{t('Scheibenrechner')}</div>
          <div className="plate-total">
            {total != null ? `${fmtNum(total)} ${unit}` : t('Kein Gewicht eingetragen')}
            <small>
              {bar.label} ({fmtNum(barWeight(bar, unit))} {unit})
            </small>
          </div>

          {total != null && !result && <p className="muted center">{t('Leichter als die Stange.')}</p>}

          {result && (
            <>
              <div className="plate-bar">
                <span className="sleeve" />
                {result.perSide.map((p, i) => (
                  <span
                    key={i}
                    className="plate"
                    style={{
                      background: (PLATE_STYLE[p] ?? PLATE_STYLE[5]).color,
                      height: `${(PLATE_STYLE[p] ?? { height: 60 }).height}%`,
                    }}
                    title={`${fmtNum(p)} ${unit}`}
                  />
                ))}
                <span className="sleeve-end" />
              </div>
              <p className="plate-list">
                {result.perSide.length
                  ? t('Pro Seite: {plates}', { plates: `${result.perSide.map(fmtNum).join(' + ')} ${unit}` })
                  : t('Nur die Stange')}
              </p>
              {result.remainder > 0 && (
                <p className="plate-warn">
                  {t('Nicht exakt ladbar – es fehlen {weight}.', { weight: `${fmtNum(result.remainder)} ${unit}` })}
                </p>
              )}
            </>
          )}
        </div>
        <button className="sheet-btn cancel" onClick={onClose}>
          {t('Schliessen')}
        </button>
      </div>
    </div>
  )
}
