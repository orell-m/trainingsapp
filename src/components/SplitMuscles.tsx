import { useMemo, useState } from 'react'
import { t } from '../i18n'
import { VOLUME_LANDMARKS, ZONE_LABEL, type VolumeZone } from '../data/volumeLandmarks'
import { defaultPerWeek, routineSets, splitSets, topGroups } from '../splitStats'
import { useExerciseMap, useStore } from '../store'
import type { Folder, Template } from '../types'
import { fmtNum, fmtSets } from '../utils'
import { ProfileCard } from './ProfileCard'
import { Segmented } from './Segmented'

/** Mindestbreite der Satzskala, wie im Profil. */
const MIN_SCALE = 32
const ZONES: VolumeZone[] = ['below', 'maintain', 'grow', 'focus', 'over']
const PER_WEEK_OPTIONS = [2, 3, 4, 5, 6]

interface Props {
  folder: Folder
  templates: Template[]
}

/** Ordnerseite: Muskelverteilung des Splits (Schwerpunkte, zu wenig und zu viel Volumen, alle Gruppen). */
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
  const perWeek = folder.perWeek ?? defaultPerWeek(workouts, now) ?? templates.length
  const groups = useMemo(() => splitSets(templates, exMap, perWeek), [templates, exMap, perWeek])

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
      title={t('Muskelverteilung')}
      info={t(
        'Gezählt wie im Profil: Hauptmuskel 1 Satz, stark beteiligter Nebenmuskel ½, Aufwärmsätze zählen nicht. Wochenwert = Sätze eines Durchgangs × Trainings pro Woche ÷ Anzahl Routinen. Die Werte zeigen die Planung, nicht das tatsächliche Training.',
      )}
    >
      <p className="split-label">{t('Trainings pro Woche')}</p>
      <Segmented
        label={t('Trainings pro Woche')}
        options={PER_WEEK_OPTIONS.map((n) => ({ value: n, label: String(n) }))}
        value={perWeek}
        onChange={(n) => saveFolder({ ...folder, perWeek: n })}
      />
      <p className="split-note">
        {t('Jede Routine etwa {x}× pro Woche', { x: fmtNum(Math.round((perWeek / routinesWithSets.length) * 10) / 10) })}
      </p>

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
