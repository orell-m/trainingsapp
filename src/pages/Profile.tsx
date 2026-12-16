import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart } from '../components/BarChart'
import { GoalSection } from '../components/GoalSection'
import { Icon } from '../components/Icon'
import { Segmented } from '../components/Segmented'
import { t } from '../i18n'
import {
  dayStart,
  groupsIn,
  lastWeeks,
  SESSION_CAP,
  setsOf,
  setsPerGroupByWeek,
  setsPerGroupInRange,
  workoutStreak,
  weekStart,
  workoutsPerWeek,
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
import { fmtNum, fmtSets, round1, useNow } from '../utils'

const shortDate = new Intl.DateTimeFormat('de-CH', { day: 'numeric', month: 'short' })
const axisDate = new Intl.DateTimeFormat('de-CH', { day: '2-digit', month: '2-digit' })
const longDate = new Intl.DateTimeFormat('de-CH', { day: 'numeric', month: 'long', year: 'numeric' })

const RANGES = [
  { value: 4, label: '4W' },
  { value: 8, label: '8W' },
  { value: 12, label: '12W' },
  { value: 26, label: '6M' },
]
/** Wochen, durch die man im Kalenderwochen-Modus blättern kann. */
const MAX_WEEKS = 26
/** Mindestbreite der Satzskala (höchste Fokus-Obergrenze ist 30). */
const MIN_SCALE = 32
const ZONES: VolumeZone[] = ['below', 'maintain', 'grow', 'focus', 'over']
/** Abgeschlossene Wochen für den Durchschnitt in der aufgeklappten Zeile. */
const AVG_WEEKS = 4

/** «30. Nov. – 6. Dez.» für die Woche, die am Montag `start` beginnt. */
const weekLabel = (start: number) => {
  const end = new Date(start)
  end.setDate(end.getDate() + 6)
  return `${shortDate.format(start)} – ${shortDate.format(end)}`
}

/** Stufe einer Muskelgruppe; null für Gruppen ohne Richtwerte (Nacken, Rotatorenmanschette, Sonstige). */
const zoneFor = (group: string, sets: number): VolumeZone | null => {
  const r = VOLUME_LANDMARKS[group]
  return r ? zoneOf(sets, r) : null
}

export function Profile() {
  const name = useStore((s) => s.profileName)
  const setName = useStore((s) => s.setProfileName)
  const workouts = useStore((s) => s.workouts)
  const exMap = useExerciseMap()

  // Ändert sich nur beim Wechsel von Tag bzw. Woche, auch wenn die App offen bleibt.
  const now = useNow(60_000)
  const today = dayStart(now)
  const monday = weekStart(now)
  const allWeeks = useMemo(() => lastWeeks(monday, MAX_WEEKS), [monday])
  const thisWeek = allWeeks[allWeeks.length - 1]

  const [editing, setEditing] = useState(false)
  const [weeksBack, setWeeksBack] = useState(8)
  const [mode, setMode] = useState<'rolling' | 'week'>('rolling')
  const [weekIdx, setWeekIdx] = useState(MAX_WEEKS - 1)
  const [open, setOpen] = useState<string | null>(null)
  const [info, setInfo] = useState(false)

  const weeks = allWeeks.slice(-weeksBack)
  const perWeekAll = useMemo(() => workoutsPerWeek(workouts, allWeeks), [workouts, allWeeks])
  const perWeek = perWeekAll.slice(-weeksBack)
  const setsByWeek = useMemo(() => setsPerGroupByWeek(workouts, exMap, allWeeks), [workouts, exMap, allWeeks])

  // Ø über abgeschlossene Wochen des Zeitraums (die laufende Woche ist noch nicht fertig).
  const done = perWeek.slice(0, -1)
  const avg = done.length ? done.reduce((a, b) => a + b, 0) / done.length : 0
  const streak = workoutStreak(workouts, thisWeek)
  const total = workouts.length
  const first = total ? Math.min(...workouts.map((w) => w.startedAt)) : null

  // Sätze pro Muskelgruppe: letzte 7 Tage (rollend, inkl. heute) oder eine Kalenderwoche.
  const shownWeek = allWeeks[weekIdx]
  const weekSets = useMemo(
    () =>
      mode === 'rolling'
        ? setsPerGroupInRange(workouts, exMap, dayStart(today, 6), dayStart(today, -1))
        : (setsByWeek.get(shownWeek) ?? {}),
    [mode, workouts, exMap, today, setsByWeek, shownWeek],
  )
  const groups = groupsIn([...setsByWeek.values(), weekSets])
  // sort ist stabil: Gleichstände behalten die Reihenfolge von groups.
  const sorted = [...groups].sort((a, b) => setsOf(weekSets, b) - setsOf(weekSets, a))
  const scale = Math.max(MIN_SCALE, ...groups.map((g) => setsOf(weekSets, g) * 1.05))
  const pct = (v: number) => `${(Math.min(v, scale) / scale) * 100}%`
  const focusCount = groups.filter((g) => zoneFor(g, setsOf(weekSets, g)) === 'focus').length
  // Die letzten abgeschlossenen Kalenderwochen (ohne die laufende); einzelne Wochen schwanken stark.
  const recentWeeks = allWeeks.slice(-AVG_WEEKS - 1, -1)
  const recentAvg = (g: string) => recentWeeks.reduce((a, w) => a + setsOf(setsByWeek.get(w), g), 0) / AVG_WEEKS

  const finishEdit = () => setEditing(false)

  return (
    <div className="page">
      <div className="profile-head">
        <Link className="icon-btn settings-link" to="/einstellungen" aria-label={t('Einstellungen')}>
          <Icon name="gear" size={22} />
        </Link>
        {editing ? (
          <input
            className="profile-name-input"
            autoFocus
            aria-label="Dein Name"
            placeholder="Dein Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={finishEdit}
            onKeyDown={(e) => e.key === 'Enter' && finishEdit()}
          />
        ) : (
          <button className="profile-title" onClick={() => setEditing(true)} aria-label="Namen bearbeiten">
            <h1>{name.trim() || 'Profil'}</h1>
            <span className="profile-edit">
              <Icon name="edit" size={18} />
              {!name.trim() && 'Name hinzufügen'}
            </span>
          </button>
        )}
        <p className="muted small">{first ? `${total} Trainings seit ${longDate.format(first)}` : 'Noch keine Trainings'}</p>
      </div>

      <div className="record-grid profile-tiles">
        <div className="record">
          <small>Diese Woche</small>
          <strong>{perWeekAll[perWeekAll.length - 1]}</strong>
        </div>
        <div className="record">
          <small>Ø pro Woche</small>
          <strong>{fmtNum(round1(avg))}</strong>
        </div>
        <div className="record">
          <small>Serie</small>
          <strong>{streak}</strong>
          <span>{streak === 1 ? 'Woche' : 'Wochen'}</span>
        </div>
      </div>

      <GoalSection />

      <Segmented label="Zeitraum" options={RANGES} value={weeksBack} onChange={setWeeksBack} />

      <BarChart
        title="Trainings pro Woche"
        bars={weeks.map((w, i) => ({
          label: weekLabel(w),
          axis: axisDate.format(w),
          value: perWeek[i],
          current: i === weeks.length - 1,
        }))}
        format={(v) => `${v} ${v === 1 ? 'Training' : 'Trainings'}`}
        average={avg}
      />

      <div className="section-title">
        <h3>Sätze pro Muskelgruppe</h3>
        <button className="info-toggle" aria-label="Zählweise erklären" aria-expanded={info} onClick={() => setInfo((v) => !v)}>
          <Icon name="info" size={20} />
        </button>
      </div>
      {info && (
        <p className="info-text">
          Hauptmuskel zählt voll, stark beteiligte Nebenmuskeln halb, leicht beteiligte (von Hand geprüft) zu einem
          Viertel, sonst nicht. Aufwärmsätze zählen nicht. Pro Training zählen pro Muskel die ersten {SESSION_CAP}{' '}
          Sätze voll, weitere halb. Die Bereiche gelten für harte Sätze nahe am Versagen und sind Startwerte für
          Fortgeschrittene (Pelland et al. 2025, Remmert et al. 2026, Bickel et al. 2011). Über {GLOBAL_UPPER_LIMIT}{' '}
          Sätzen ist kein Zusatznutzen nachweisbar. Höchstens {MAX_FOCUS_MUSCLES} Muskeln gleichzeitig im Fokus, die
          übrigen Richtung Erhalt.
        </p>
      )}

      <Segmented
        label="Zeitfenster"
        options={[
          { value: 'rolling', label: 'Letzte 7 Tage' },
          { value: 'week', label: 'Kalenderwoche' },
        ]}
        value={mode}
        onChange={setMode}
      />
      {mode === 'week' && (
        <div className="week-nav">
          <button aria-label="Vorherige Woche" disabled={weekIdx === 0} onClick={() => setWeekIdx((i) => i - 1)}>
            ‹
          </button>
          <span>{weekIdx === MAX_WEEKS - 1 ? 'Diese Woche' : weekLabel(shownWeek)}</span>
          <button aria-label="Nächste Woche" disabled={weekIdx === MAX_WEEKS - 1} onClick={() => setWeekIdx((i) => i + 1)}>
            ›
          </button>
        </div>
      )}

      {focusCount > MAX_FOCUS_MUSCLES && (
        <p className="focus-hint">
          {focusCount} Muskeln im Fokus. Sinnvoll sind höchstens {MAX_FOCUS_MUSCLES} gleichzeitig; die übrigen Richtung
          Erhalt.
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
                  {g}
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
                  <BarChart
                    title={`${g}: Sätze pro Woche`}
                    bars={weeks.map((w) => ({
                      label: weekLabel(w),
                      axis: axisDate.format(w),
                      value: round1(setsOf(setsByWeek.get(w), g)),
                      current: w === thisWeek,
                    }))}
                    format={(x) => `${fmtSets(x)} ${x === 1 ? 'Satz' : 'Sätze'}`}
                    valueLabel={fmtSets}
                    guides={r ? [...new Set([r.maintenance[0], r.normal[0], r.focus?.[0] ?? r.normal[1]])].filter((x) => x > 0) : []}
                  />
                  <div className="group-detail">
                    {detail && v > 0 && (
                      <p>
                        Davon direkt {fmtSets(detail.direct)}, indirekt {fmtSets(round1(v) - round1(detail.direct))}
                      </p>
                    )}
                    <p>
                      Ø der letzten {AVG_WEEKS} abgeschlossenen Wochen: <strong>{fmtSets(avg4)}</strong>
                      {avgZone && <span className={`zone-label ${avgZone}`}> · {ZONE_LABEL[avgZone]}</span>}
                    </p>
                    {detail?.capped && (
                      <p className="detail-hint">
                        In mindestens einem Training mehr als {SESSION_CAP} Sätze: Zusatznutzen gering, besser auf ein
                        weiteres Training verteilen.
                      </p>
                    )}
                    {v > GLOBAL_UPPER_LIMIT && (
                      <p className="detail-hint">
                        Ab ca. {GLOBAL_UPPER_LIMIT} Sätzen pro Woche ist kein Zusatznutzen mehr nachweisbar.
                      </p>
                    )}
                  </div>
                  <p className="zone-ranges">
                    {r
                      ? `Erhalt ${r.maintenance[0]}–${r.maintenance[1]} · Aufbau ${r.normal[0]}–${r.normal[1]} · ${
                          r.focus ? `Fokus ${r.focus[0]}–${r.focus[1]}` : 'kein Fokus vorgesehen'
                        }${r.note ? `. ${r.note}` : ''}`
                      : 'Für diese Gruppe gibt es keine Richtwerte.'}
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
    </div>
  )
}
