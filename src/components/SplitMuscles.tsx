import { useMemo, useState } from 'react'
import { LOCALE, t } from '../i18n'
import { VOLUME_LANDMARKS, ZONE_LABEL, type VolumeZone } from '../data/volumeLandmarks'
import {
  WEEK_DAYS,
  defaultPerWeek,
  evenCounts,
  hasSchedule,
  routineSets,
  scheduleCounts,
  splitSets,
  topGroups,
} from '../splitStats'
import { useExerciseMap, useStore } from '../store'
import type { Folder, Template } from '../types'
import { fmtNum, fmtSets } from '../utils'
import { ProfileCard } from './ProfileCard'

/** Mindestbreite der Satzskala, wie im Profil. */
const MIN_SCALE = 32
const ZONES: VolumeZone[] = ['below', 'maintain', 'grow', 'focus', 'over']
/** Wochentagsnamen Montag bis Sonntag (der 1. Januar 2024 war ein Montag). */
const weekdayFmt = new Intl.DateTimeFormat(LOCALE, { weekday: 'long' })
const WEEKDAYS = Array.from({ length: WEEK_DAYS }, (_, i) => weekdayFmt.format(new Date(2024, 0, 1 + i)))

interface Props {
  folder: Folder
  templates: Template[]
}

/** Ordnerseite: Wochenplanung des Splits (Wochenplan und geplantes Volumen) (Schwerpunkte, zu wenig und zu viel Volumen, alle Gruppen). */
export function SplitMuscles({ folder, templates }: Props) {
  const exMap = useExerciseMap()
  const workouts = useStore((s) => s.workouts)
  const saveFolder = useStore((s) => s.saveFolder)
  const [now] = useState(() => Date.now())

  const perRoutine = useMemo(
    () => templates.map((tpl) => ({ tpl, top: topGroups(routineSets(tpl, exMap)) })),
    [templates, exMap],
  )
  const routinesWithSets = perRoutine.filter((r) => r.top.length > 0)
  const planned = hasSchedule(folder.schedule, templates)
  const counts = useMemo(
    () =>
      planned ? scheduleCounts(folder.schedule, templates) : evenCounts(templates, exMap, folder.perWeek ?? defaultPerWeek(workouts, now) ?? templates.length),
    [planned, folder.schedule, folder.perWeek, templates, exMap, workouts, now],
  )
  const groups = useMemo(() => splitSets(templates, exMap, counts), [templates, exMap, counts])

  const setDay = (i: number, id: string | null) => {
    const next = Array.from({ length: WEEK_DAYS }, (_, d) => (d === i ? id : (folder.schedule?.[d] ?? null)))
    saveFolder({ ...folder, schedule: next })
  }
  const summary = templates
    .filter((tpl) => (counts[tpl.id] ?? 0) > 0)
    .map((tpl) => `${tpl.name} ${fmtNum(counts[tpl.id])}×`)
    .join(' · ')

  if (!routinesWithSets.length) return null

  const sorted = Object.entries(groups)
    .filter(([, v]) => v.zone || v.perCycle > 0)
    .sort((a, b) => b[1].perWeek - a[1].perWeek)
  const scale = Math.max(MIN_SCALE, ...sorted.map(([, v]) => v.perWeek * 1.05))
  const pct = (v: number) => `${(Math.min(v, scale) / scale) * 100}%`
  const listOf = (zones: VolumeZone[]) =>
    sorted
      .filter(([, v]) => v.zone && zones.includes(v.zone))
      .sort((a, b) => a[1].perWeek - b[1].perWeek)
      .map(([g, v]) => `${t(g)} ${fmtSets(v.perWeek)}`)
      .join(' · ')
  const low = listOf(['below', 'maintain'])
  const high = listOf(['over'])

  return (
    <ProfileCard
      title={t('Wochenplanung')}
      info={t(
        'Gezählt wie im Profil: Hauptmuskel 1 Satz, stark beteiligter Nebenmuskel ½, Aufwärmsätze zählen nicht. Wochenwert = Sätze der Routine × Anzahl Trainings pro Woche laut Wochenplan, über alle Routinen summiert. Die Werte zeigen die Planung, nicht das tatsächliche Training.',
      )}
    >
      <p className="split-label">{t('Wochenplan')}</p>
      <div className="week-plan">
        {WEEKDAYS.map((day, i) => {
          const id = folder.schedule?.[i] ?? null
          return (
            <label key={day} className="week-plan-row">
              <span>{day}</span>
              <select value={templates.some((tpl) => tpl.id === id) ? (id ?? '') : ''} onChange={(e) => setDay(i, e.target.value || null)}>
                <option value="">{t('Ruhetag')}</option>
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name}
                  </option>
                ))}
              </select>
            </label>
          )
        })}
      </div>
      {planned ? (
        <p className="split-note">{t('{list} pro Woche', { list: summary })}</p>
      ) : (
        <p className="split-note">
          {t('Noch kein Wochenplan: Die Trainings sind gleichmässig auf die Routinen verteilt. Lege fest, wann du welche Routine trainierst, damit die Verteilung stimmt.')}
        </p>
      )}

      {low && (
        <div className="split-hint low">
          <strong>{t('Zu wenig Volumen')}</strong>
          <span>{low}</span>
        </div>
      )}
      {high && (
        <div className="split-hint high">
          <strong>{ZONE_LABEL.over}</strong>
          <span>{high}</span>
        </div>
      )}
      {!low && !high && <p className="split-note">{t('Alle Muskelgruppen bekommen mindestens Aufbauvolumen.')}</p>}

      <h4 className="split-sub">{t('Schwerpunkte je Routine')}</h4>
      <ul className="split-focus">
        {routinesWithSets.map(({ tpl, top }) => (
          <li key={tpl.id}>
            <strong>{tpl.name}:</strong> {top.map((x) => `${t(x.group)} ${fmtSets(x.sets)}`).join(' · ')}
          </li>
        ))}
      </ul>

      <h4 className="split-sub">{t('Alle Muskelgruppen')}</h4>
      <div className="legend">
        {ZONES.map((z) => (
          <span key={z}>
            <i className={`dot ${z}`} /> {ZONE_LABEL[z]}
          </span>
        ))}
      </div>
      <div className="group-bars">
        {sorted.map(([g, v]) => {
          const r = VOLUME_LANDMARKS[g]
          const zone = v.zone
          return (
            <div key={g} className={`group-row ${zone ?? 'none'}${v.perWeek <= 0 ? ' zero' : ''}`}>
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
                <div className={`group-fill ${zone ?? 'none'}`} style={{ width: pct(v.perWeek) }} />
              </div>
              <strong>{fmtSets(v.perWeek)}</strong>
            </div>
          )
        })}
      </div>
    </ProfileCard>
  )
}
