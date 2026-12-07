import { useMemo, useState } from 'react'
import { BarChart } from '../components/BarChart'
import { groupsIn, lastWeeks, setsPerGroupByWeek, weekStart, workoutsPerWeek } from '../profileStats'
import { useExerciseMap, useStore } from '../store'
import { fmtNum, useNow } from '../utils'

const shortDate = new Intl.DateTimeFormat('de-CH', { day: 'numeric', month: 'short' })
const longDate = new Intl.DateTimeFormat('de-CH', { day: 'numeric', month: 'long', year: 'numeric' })

const RANGES = [4, 8, 12, 26]

/** «30. Nov. – 6. Dez.» für die Woche, die am Montag `start` beginnt. */
const weekLabel = (start: number) => {
  const end = new Date(start)
  end.setDate(end.getDate() + 6)
  return `${shortDate.format(start)} – ${shortDate.format(end)}`
}

export function Profile() {
  const name = useStore((s) => s.profileName)
  const setName = useStore((s) => s.setProfileName)
  const workouts = useStore((s) => s.workouts)
  const exMap = useExerciseMap()

  // Montag der aktuellen Woche; ändert sich nur beim Wochenwechsel, auch wenn die App offen bleibt.
  const thisWeek = weekStart(useNow(60_000))
  const [weeksBack, setWeeksBack] = useState(8)
  const [weekPick, setWeekPick] = useState<number | null>(null)
  const [group, setGroup] = useState('Brust')

  const weeks = useMemo(() => lastWeeks(thisWeek, weeksBack), [thisWeek, weeksBack])
  const perWeek = useMemo(() => workoutsPerWeek(workouts, weeks), [workouts, weeks])
  const sets = useMemo(() => setsPerGroupByWeek(workouts, exMap, weeks), [workouts, exMap, weeks])
  const groups = groupsIn(sets.values())

  const currentWeek = weeks[weeks.length - 1]
  const week = weekPick != null && sets.has(weekPick) ? weekPick : currentWeek
  const weekSets = sets.get(week) ?? {}
  const maxSets = Math.max(1, ...groups.map((g) => weekSets[g] ?? 0))

  const first = workouts.length ? Math.min(...workouts.map((w) => w.startedAt)) : null
  const total = workouts.length
  const nameOf = (w: number) => (w === currentWeek ? 'Diese Woche' : w === weeks[weeks.length - 2] ? 'Letzte Woche' : null)

  const fmtSets = (v: number) => `${fmtNum(Math.round(v * 10) / 10)} Sätze`

  return (
    <div className="page">
      <h1>{name.trim() ? name.trim() : 'Profil'}</h1>

      <div className="form-body profile-name">
        <label>
          Dein Name
          <input placeholder="z. B. Orell" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
      </div>

      <div className="record-grid profile-tiles">
        <div className="record">
          <small>Trainings gesamt</small>
          <strong>{total}</strong>
          <span>{first ? `seit ${longDate.format(first)}` : 'noch keine'}</span>
        </div>
        <div className="record">
          <small>Diese Woche</small>
          <strong>{perWeek[perWeek.length - 1]}</strong>
          <span>Ø {fmtNum(Math.round((perWeek.reduce((a, b) => a + b, 0) / perWeek.length) * 10) / 10)} pro Woche (letzte {weeksBack})</span>
        </div>
      </div>

      <div className="form-body profile-name">
        <label>
          Zeitraum
          <select value={weeksBack} onChange={(e) => setWeeksBack(Number(e.target.value))}>
            {RANGES.map((n) => (
              <option key={n} value={n}>
                Letzte {n} Wochen
              </option>
            ))}
          </select>
        </label>
      </div>

      <BarChart
        title="Trainings pro Woche"
        bars={weeks.map((w, i) => ({ label: weekLabel(w), value: perWeek[i] }))}
        format={(v) => `${v} ${v === 1 ? 'Training' : 'Trainings'}`}
      />

      <h3 className="detail-section">Sätze pro Muskelgruppe</h3>
      <p className="muted small">
        Pro Satz zählt der Hauptmuskel voll, ein Nebenmuskel halb und ein nur leicht beteiligter Muskel ein Viertel. Aufwärm-Sätze zählen nicht.
      </p>

      <div className="form-body profile-name">
        <label>
          Woche
          <select value={week} onChange={(e) => setWeekPick(Number(e.target.value))}>
            {[...weeks].reverse().map((w) => (
              <option key={w} value={w}>
                {nameOf(w) ? `${nameOf(w)} (${weekLabel(w)})` : weekLabel(w)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="group-bars">
        {groups.map((g) => (
          <div key={g} className="group-row">
            <span>{g}</span>
            <div className="group-track">
              <div className="group-fill" style={{ width: `${((weekSets[g] ?? 0) / maxSets) * 100}%` }} />
            </div>
            <strong>{fmtNum(Math.round((weekSets[g] ?? 0) * 10) / 10)}</strong>
          </div>
        ))}
      </div>

      <div className="form-body profile-name">
        <label>
          Muskelgruppe im Verlauf
          <select value={group} onChange={(e) => setGroup(e.target.value)}>
            {groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
      </div>
      <BarChart
        title={`Sätze pro Woche: ${group}`}
        bars={weeks.map((w) => ({ label: weekLabel(w), value: Math.round((sets.get(w)?.[group] ?? 0) * 10) / 10 }))}
        format={fmtSets}
      />
    </div>
  )
}
