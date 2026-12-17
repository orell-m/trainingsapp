import { useMemo, useState } from 'react'
import { t } from '../i18n'
import {
  dayStart,
  groupsIn,
  type SetsByGroup,
  SESSION_CAP,
  setsOf,
  setsPerGroupByWeek,
  setsPerGroupInRange,
} from '../profileStats'
import {
  GLOBAL_UPPER_LIMIT,
  MAX_FOCUS_MUSCLES,
  VOLUME_LANDMARKS,
  ZONE_LABEL,
  zoneOf,
  type VolumeZone,
} from '../data/volumeLandmarks'
import { useExerciseMap, useStore } from '../store'
import { fmtSets, round1 } from '../utils'
import { axisDate, MAX_WEEKS, weekLabel, weekRangeLabel } from '../weekLabels'
import { BarChart } from './BarChart'
import { Icon } from './Icon'
import { RangePicker } from './RangePicker'
import { Segmented } from './Segmented'

/** Mindestbreite der Satzskala (höchste Fokus-Obergrenze ist 30). */
const MIN_SCALE = 32
const ZONES: VolumeZone[] = ['below', 'maintain', 'grow', 'focus', 'over']
/** Abgeschlossene Wochen für den Durchschnitt in der aufgeklappten Zeile. */
const AVG_WEEKS = 4

/** Stufe einer Muskelgruppe; null für Gruppen ohne Richtwerte (Nacken, Rotatorenmanschette, Sonstige). */
const zoneFor = (group: string, sets: number): VolumeZone | null => {
  const r = VOLUME_LANDMARKS[group]
  return r ? zoneOf(sets, r) : null
}

interface Props {
  /** Wochen der Zeitraum-Wahl; die Wahl steht beim Wochendiagramm der aufgeklappten Gruppe. */
  weeks: number[]
  weeksBack: number
  onWeeksBack: (weeks: number) => void
  allWeeks: number[]
  today: number
}

/** Profil, Bereich «Muskeln»: Sätze pro Muskelgruppe. */
export function ProfileMuscles({ weeks, weeksBack, onWeeksBack, allWeeks, today }: Props) {
  const workouts = useStore((s) => s.workouts)
  const exMap = useExerciseMap()
  const thisWeek = allWeeks[allWeeks.length - 1]

  const [mode, setMode] = useState<'rolling' | 'week' | 'avg'>('rolling')
  const [avgWeeks, setAvgWeeks] = useState(4)
  const [weekIdx, setWeekIdx] = useState(MAX_WEEKS - 1)
  const [open, setOpen] = useState<string | null>(null)
  const [info, setInfo] = useState(false)
  const setsByWeek = useMemo(() => setsPerGroupByWeek(workouts, exMap, allWeeks), [workouts, exMap, allWeeks])

  // Sätze pro Muskelgruppe: letzte 7 Tage (rollend, inkl. heute), eine Kalenderwoche
  // oder der Durchschnitt pro Woche über die letzten abgeschlossenen Wochen (ohne die laufende).
  const shownWeek = allWeeks[weekIdx]
  const avgRange = useMemo(() => allWeeks.slice(-avgWeeks - 1, -1), [allWeeks, avgWeeks])
  const weekSets = useMemo((): SetsByGroup => {
    if (mode === 'rolling') return setsPerGroupInRange(workouts, exMap, dayStart(today, 6), dayStart(today, -1))
    if (mode === 'week') return setsByWeek.get(shownWeek) ?? {}
    // Wochen ohne Training zählen als 0; sonst wäre der Schnitt zu hoch.
    const sum: SetsByGroup = {}
    for (const w of avgRange) {
      for (const [g, v] of Object.entries(setsByWeek.get(w) ?? {})) {
        const a = (sum[g] ??= { total: 0, direct: 0, capped: false })
        a.total += v.total
        a.direct += v.direct
        a.capped ||= v.capped
      }
    }
    const n = avgRange.length || 1
    for (const a of Object.values(sum)) {
      a.total /= n
      a.direct /= n
    }
    return sum
  }, [mode, workouts, exMap, today, setsByWeek, shownWeek, avgRange])
  const groups = groupsIn([...setsByWeek.values(), weekSets])
  // sort ist stabil: Gleichstände behalten die Reihenfolge von groups.
  const sorted = [...groups].sort((a, b) => setsOf(weekSets, b) - setsOf(weekSets, a))
  const scale = Math.max(MIN_SCALE, ...groups.map((g) => setsOf(weekSets, g) * 1.05))
  const pct = (v: number) => `${(Math.min(v, scale) / scale) * 100}%`
  const focusCount = groups.filter((g) => zoneFor(g, setsOf(weekSets, g)) === 'focus').length
  // Die letzten abgeschlossenen Kalenderwochen (ohne die laufende); einzelne Wochen schwanken stark.
  const recentWeeks = allWeeks.slice(-AVG_WEEKS - 1, -1)
  const recentAvg = (g: string) => recentWeeks.reduce((a, w) => a + setsOf(setsByWeek.get(w), g), 0) / AVG_WEEKS

  return (
    <>
      <div className="section-title">
        <h3>{t('Sätze pro Muskelgruppe')}</h3>
        <button className="info-toggle" aria-label={t('Zählweise erklären')} aria-expanded={info} onClick={() => setInfo((v) => !v)}>
          <Icon name="info" size={20} />
        </button>
      </div>
      {info && (
        <p className="info-text">
          {t(
            'Hauptmuskel zählt voll, stark beteiligte Nebenmuskeln halb, leicht beteiligte (von Hand geprüft) zu einem Viertel, sonst nicht. Aufwärmsätze zählen nicht. Pro Training zählen pro Muskel die ersten {cap} Sätze voll, weitere halb. Die Bereiche gelten für harte Sätze nahe am Versagen und sind Startwerte für Fortgeschrittene (Pelland et al. 2025, Remmert et al. 2026, Bickel et al. 2011). Über {limit} Sätzen ist kein Zusatznutzen nachweisbar. Höchstens {focus} Muskeln gleichzeitig im Fokus, die übrigen Richtung Erhalt.',
            { cap: SESSION_CAP, limit: GLOBAL_UPPER_LIMIT, focus: MAX_FOCUS_MUSCLES },
          )}
        </p>
      )}

      <Segmented
        label={t('Zeitfenster')}
        options={[
          { value: 'rolling', label: t('Letzte 7 Tage') },
          { value: 'week', label: t('Kalenderwoche') },
          { value: 'avg', label: t('Durchschnitt') },
        ]}
        value={mode}
        onChange={setMode}
      />
      {mode === 'week' && (
        <div className="week-nav">
          <button aria-label={t('Vorherige Woche')} disabled={weekIdx === 0} onClick={() => setWeekIdx((i) => i - 1)}>
            ‹
          </button>
          <span>{weekIdx === MAX_WEEKS - 1 ? t('Diese Woche') : weekLabel(shownWeek)}</span>
          <button aria-label={t('Nächste Woche')} disabled={weekIdx === MAX_WEEKS - 1} onClick={() => setWeekIdx((i) => i + 1)}>
            ›
          </button>
        </div>
      )}

      {mode === 'avg' && (
        <>
          <RangePicker value={avgWeeks} onChange={setAvgWeeks} />
          <p className="info-text">
            {t('Ø pro Woche, {range}', { range: weekRangeLabel(avgRange[0], avgRange[avgRange.length - 1]) })}
          </p>
        </>
      )}

      {focusCount > MAX_FOCUS_MUSCLES && (
        <p className="focus-hint">
          {t('{n} Muskeln im Fokus. Sinnvoll sind höchstens {max} gleichzeitig; die übrigen Richtung Erhalt.', {
            n: focusCount,
            max: MAX_FOCUS_MUSCLES,
          })}
        </p>
      )}

      <div className="group-bars">
        {sorted.map((g) => {
          const v = setsOf(weekSets, g)
          const r = VOLUME_LANDMARKS[g]
          const zone = zoneFor(g, v)
          const expanded = open === g
          const detail = weekSets[g]
          const avg4 = expanded ? recentAvg(g) : 0
          const avgZone = zoneFor(g, avg4)
          return (
            <div key={g}>
              <button
                className={`group-row ${zone ?? 'none'}${v <= 0 ? ' zero' : ''}`}
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? null : g)}
              >
                <span className="group-name">
                  {t(g)}
                  {zone && <small className={`zone-label ${zone}`}>{ZONE_LABEL[zone]}</small>}
                </span>
                <div className="group-track">
                  {r && (
                    <>
                      <div
                        className="zone-band grow"
                        style={{ left: pct(r.normal[0]), width: `calc(${pct(r.focus?.[0] ?? r.normal[1])} - ${pct(r.normal[0])})` }}
                      />
                      {r.focus && (
                        <div
                          className="zone-band focus"
                          style={{ left: pct(r.focus[0]), width: `calc(${pct(r.focus[1])} - ${pct(r.focus[0])})` }}
                        />
                      )}
                      {r.maintenance[0] > 0 && <div className="zone-mark" style={{ left: pct(r.maintenance[0]) }} />}
                    </>
                  )}
                  <div className={`group-fill ${zone ?? 'none'}`} style={{ width: pct(v) }} />
                </div>
                <strong>{fmtSets(v)}</strong>
              </button>
              {expanded && (
                <>
                  <RangePicker value={weeksBack} onChange={onWeeksBack} />
                  <BarChart
                    title={t('{group}: Sätze pro Woche', { group: t(g) })}
                    bars={weeks.map((w) => ({
                      label: weekLabel(w),
                      axis: axisDate.format(w),
                      value: round1(setsOf(setsByWeek.get(w), g)),
                      current: w === thisWeek,
                    }))}
                    format={(x) => `${fmtSets(x)} ${x === 1 ? t('Satz') : t('Sätze')}`}
                    valueLabel={fmtSets}
                    guides={r ? [...new Set([r.maintenance[0], r.normal[0], r.focus?.[0] ?? r.normal[1]])].filter((x) => x > 0) : []}
                  />
                  <div className="group-detail">
                    {detail && v > 0 && (
                      <p>
                        {t('Davon direkt {direct}, indirekt {indirect}', {
                          direct: fmtSets(detail.direct),
                          indirect: fmtSets(round1(v) - round1(detail.direct)),
                        })}
                      </p>
                    )}
                    <p>
                      {t('Ø der letzten {n} abgeschlossenen Wochen:', { n: AVG_WEEKS })} <strong>{fmtSets(avg4)}</strong>
                      {avgZone && <span className={`zone-label ${avgZone}`}> · {ZONE_LABEL[avgZone]}</span>}
                    </p>
                    {detail?.capped && (
                      <p className="detail-hint">
                        {t('In mindestens einem Training mehr als {cap} Sätze: Zusatznutzen gering, besser auf ein weiteres Training verteilen.', {
                          cap: SESSION_CAP,
                        })}
                      </p>
                    )}
                    {v > GLOBAL_UPPER_LIMIT && (
                      <p className="detail-hint">
                        {t('Ab ca. {limit} Sätzen pro Woche ist kein Zusatznutzen mehr nachweisbar.', { limit: GLOBAL_UPPER_LIMIT })}
                      </p>
                    )}
                  </div>
                  <p className="zone-ranges">
                    {r
                      ? `${t('Erhalt')} ${r.maintenance[0]}–${r.maintenance[1]} · ${t('Aufbau')} ${r.normal[0]}–${r.normal[1]} · ${
                          r.focus ? `${t('Fokus')} ${r.focus[0]}–${r.focus[1]}` : t('kein Fokus vorgesehen')
                        }${r.note ? `. ${r.note}` : ''}`
                      : t('Für diese Gruppe gibt es keine Richtwerte.')}
                  </p>
                </>
              )}
            </div>
          )
        })}
      </div>
      <div className="legend">
        {ZONES.map((z) => (
          <span key={z}>
            <i className={`dot ${z}`} /> {ZONE_LABEL[z]}
          </span>
        ))}
      </div>
    </>
  )
}
