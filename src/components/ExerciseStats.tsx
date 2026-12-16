import { LOCALE, t } from '../i18n'
import { useMemo, useState } from 'react'
import {
  e1rm,
  exerciseRecords,
  exerciseRepRecords,
  exerciseRepSessions,
  exerciseSessions,
  exerciseTimeRecords,
  exerciseTimeSessions,
  type GripFilter,
  type StatSet,
} from '../stats'
import { GRIPS, gripsOf } from '../data/variants'
import { useExerciseMap, useStore } from '../store'
import { DAY_MS, fmtNum, fmtSeconds, round1, TYPE_SUFFIX } from '../utils'
import { resolvePrefs, toUnit } from '../weights'
import { LineChart } from './LineChart'

export type StatsTab = 'history' | 'records' | 'charts'

const dateFmt = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })
const shortDate = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' })

const RANGES = [
  { label: t('1 Monat'), days: 30 },
  { label: t('3 Monate'), days: 91 },
  { label: t('6 Monate'), days: 182 },
  { label: t('1 Jahr'), days: 365 },
  { label: t('Alles'), days: 0 },
]

const ALL = 'all'

/**
 * Verlauf, Rekorde und Diagramme einer Übung; bei den Diagrammen wählbare Zeitspanne. Bei Übungen mit
 * Griffwahl gelten sie je Griff (Vorauswahl: `grip` bzw. der zuletzt verwendete Griff).
 */
export function ExerciseStats({ exerciseId, tab, grip }: { exerciseId: string; tab: StatsTab; grip?: string }) {
  // Beginn der Zeitspanne wird beim Antippen festgelegt (0: alle Trainings).
  const [range, setRange] = useState({ days: 0, since: 0 })
  const workouts = useStore((s) => s.workouts)

  // Griffe, mit denen die Übung schon gemacht wurde (null: ohne Angabe), zuletzt verwendeter zuerst.
  const used = useMemo(() => {
    const seen: (string | null)[] = []
    for (const w of [...workouts].sort((a, b) => b.startedAt - a.startedAt)) {
      for (const e of w.exercises) {
        const g = e.grip ?? null
        if (e.exerciseId === exerciseId && e.sets.length && !seen.includes(g)) seen.push(g)
      }
    }
    return seen
  }, [workouts, exerciseId])
  const options = useMemo(() => {
    const order = gripsOf(exerciseId)
    const rank = (g: string | null) => (g == null ? order.length + 1 : order.indexOf(g) === -1 ? order.length : order.indexOf(g))
    return [...used].sort((a, b) => rank(a) - rank(b))
  }, [used, exerciseId])
  const showGrips = used.some((g) => g != null)

  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const preset = grip && used.includes(grip) ? grip : (used[0] ?? null)
  const selected = picked === undefined ? preset : picked
  const filter: GripFilter = !showGrips || selected === ALL ? undefined : selected

  return (
    <div>
      {showGrips && (
        <div className="range-bar" role="group" aria-label={t('Griff')}>
          {[...options, ALL].map((g) => (
            <button key={g ?? 'none'} className={`chip small${selected === g ? ' on' : ''}`} onClick={() => setPicked(g)}>
              {g === ALL ? t('Alle Griffe') : g == null ? t('Ohne Angabe') : (GRIPS[g] ?? g)}
            </button>
          ))}
        </div>
      )}
      {tab === 'charts' && (
        <div className="range-bar" role="group" aria-label={t('Zeitspanne')}>
          {RANGES.map((r) => (
            <button key={r.days} className={`chip small${range.days === r.days ? ' on' : ''}`}
              onClick={() => setRange({ days: r.days, since: r.days ? Date.now() - r.days * DAY_MS : 0 })}>
              {r.label}
            </button>
          ))}
        </div>
      )}
      <StatsBody exerciseId={exerciseId} tab={tab} since={range.since} grip={filter} />
    </div>
  )
}

/** Verlauf, Rekorde und Diagramme einer Übung, berechnet aus den abgeschlossenen Trainings. */
function StatsBody({ exerciseId, tab, since, grip }: { exerciseId: string; tab: StatsTab; since: number; grip: GripFilter }) {
  // Diagramme zeigen nur Trainings ab `since`.
  const recent = <T extends { date: number }>(xs: T[]) => xs.filter((x) => x.date >= since)
  const workouts = useStore((s) => s.workouts)
  const prefs = useStore((s) => s.exercisePrefs[exerciseId])
  const ex = useExerciseMap().get(exerciseId)
  const { unit } = resolvePrefs(ex, prefs)

  const isTime = ex?.tracking === 'time'
  const sessions = useMemo(() => exerciseSessions(workouts, exerciseId, grip), [workouts, exerciseId, grip])
  const timeSessions = useMemo(() => exerciseTimeSessions(workouts, exerciseId, grip), [workouts, exerciseId, grip])
  const timeRecords = useMemo(() => exerciseTimeRecords(timeSessions), [timeSessions])
  const records = useMemo(() => exerciseRecords(sessions), [sessions])
  const repSessions = useMemo(() => exerciseRepSessions(workouts, exerciseId, grip), [workouts, exerciseId, grip])
  const repRecords = useMemo(() => exerciseRepRecords(repSessions), [repSessions])

  const w = (kg: number) => `${fmtNum(toUnit(kg, unit))} ${unit}`
  const setText = (s: StatSet) => `${w(s.weight)} × ${s.reps}`

  if (isTime) {
    if (!timeSessions.length) {
      return <p className="muted">{t('Noch keine abgeschlossenen Trainings mit dieser Übung. Aufwärm-Sets zählen nicht.')}</p>
    }
    if (tab === 'history') {
      return (
        <div className="stats-history">
          {timeSessions.map((s) => (
            <article key={s.workoutId} className="card">
              <h4>{dateFmt.format(s.date)}</h4>
              {s.location && <p className="muted">{s.location}</p>}
              <ol>
                {s.sets.map((x) => (
                  <li key={x.id}>
                    {fmtSeconds(x.seconds)}
                    {TYPE_SUFFIX[x.type]}
                    {timeRecords.longest?.id === x.id && <span className="pr-badge">{t('Rekord')}</span>}
                  </li>
                ))}
              </ol>
              <p className="muted">{t('Gesamtzeit: {value}', { value: fmtSeconds(s.total) })}</p>
            </article>
          ))}
        </div>
      )
    }
    if (tab === 'records') {
      const { longest, mostTotal } = timeRecords
      return (
        <div className="record-grid">
          <div className="record">
            <small>{t('Längste Zeit')}</small>
            <strong>{fmtSeconds(longest!.seconds)}</strong>
            <span>{shortDate.format(longest!.date)}</span>
          </div>
          <div className="record">
            <small>{t('Meiste Gesamtzeit')}</small>
            <strong>{fmtSeconds(mostTotal!.total)}</strong>
            <span>{shortDate.format(mostTotal!.date)}</span>
          </div>
        </div>
      )
    }
    const asc = recent([...timeSessions].reverse())
    return (
      <div>
        <LineChart title={t('Längste Zeit')} points={asc.map((s) => ({ t: s.date, v: s.best }))} format={fmtSeconds} />
        <LineChart title={t('Gesamtzeit pro Training')} points={asc.map((s) => ({ t: s.date, v: s.total }))} format={fmtSeconds} />
      </div>
    )
  }

  // Sätze ohne Gewicht (z. B. Klimmzüge mit Körpergewicht): Statistik nach Wiederholungen.
  const repView = (() => {
    if (!repSessions.length) return null
    if (tab === 'history') {
      return (
        <div className="stats-history">
          {repSessions.map((s) => (
            <article key={s.workoutId} className="card">
              <h4>{dateFmt.format(s.date)}</h4>
              {s.location && <p className="muted">{s.location}</p>}
              <ol>
                {s.sets.map((x) => (
                  <li key={x.id}>
                    {x.reps} {t('Wdh.')}
                    {TYPE_SUFFIX[x.type]}
                    {repRecords.mostReps?.id === x.id && <span className="pr-badge">{t('Rekord')}</span>}
                  </li>
                ))}
              </ol>
              <p className="muted">{t('Total: {n} Wdh.', { n: s.total })}</p>
            </article>
          ))}
        </div>
      )
    }
    if (tab === 'records') {
      const { mostReps, mostTotal } = repRecords
      return (
        <div className="record-grid">
          <div className="record">
            <small>{t('Meiste Wdh. in einem Satz')}</small>
            <strong>{mostReps!.reps}</strong>
            <span>{shortDate.format(mostReps!.date)}</span>
          </div>
          <div className="record">
            <small>{t('Meiste Wdh. in einem Training')}</small>
            <strong>{mostTotal!.total}</strong>
            <span>{shortDate.format(mostTotal!.date)}</span>
          </div>
        </div>
      )
    }
    const asc = recent([...repSessions].reverse())
    const fmtReps = (v: number) => `${fmtNum(v)} ${t('Wdh.')}`
    return (
      <div>
        <LineChart title={t('Meiste Wdh. in einem Satz')} points={asc.map((s) => ({ t: s.date, v: s.best }))} format={fmtReps} />
        <LineChart title={t('Wdh. pro Training')} points={asc.map((s) => ({ t: s.date, v: s.total }))} format={fmtReps} />
      </div>
    )
  })()

  if (!sessions.length && repView) return repView
  const weighted = (() => {
    if (!sessions.length) {
      return <p className="muted">{t('Noch keine abgeschlossenen Trainings mit dieser Übung. Aufwärm-Sets zählen nicht.')}</p>
    }

    if (tab === 'history') {
      const recordIds = new Set([records.bestE1rm?.id, records.maxWeight?.id])
      return (
        <div className="stats-history">
          {sessions.map((s) => (
            <article key={s.workoutId} className="card">
              <h4>{dateFmt.format(s.date)}</h4>
              {s.location && <p className="muted">{s.location}</p>}
              <ol>
                {s.sets.map((x) => (
                  <li key={x.id}>
                    {setText(x)}
                    {TYPE_SUFFIX[x.type]}
                    {recordIds.has(x.id) && <span className="pr-badge">{t('Rekord')}</span>}
                  </li>
                ))}
              </ol>
              <p className="muted">{t('Volumen: {value}', { value: w(s.volume) })}</p>
            </article>
          ))}
        </div>
      )
    }

    if (tab === 'records') {
      const best = records.bestE1rm!
      const max = records.maxWeight!
      return (
        <div>
          <div className="record-grid">
            <div className="record">
              <small>{t('Geschätztes 1RM')}</small>
              <strong>{w(e1rm(best.weight, best.reps))}</strong>
              <span>
                {t('aus {set}', { set: setText(best) })} · {shortDate.format(best.date)}
              </span>
            </div>
            <div className="record">
              <small>{t('Höchstes Gewicht')}</small>
              <strong>{w(max.weight)}</strong>
              <span>
                {setText(max)} · {shortDate.format(max.date)}
              </span>
            </div>
          </div>

          <h3 className="detail-section">{t('Bestes Gewicht pro Wiederholungszahl')}</h3>
          <table className="record-table">
            <thead>
              <tr>
                <th>{t('Wdh.')}</th>
                <th>{t('Gewicht')}</th>
                <th>{t('Datum')}</th>
              </tr>
            </thead>
            <tbody>
              {records.perReps.map((s) => (
                <tr key={s.reps}>
                  <td>{s.reps}</td>
                  <td>{w(s.weight)}</td>
                  <td>{shortDate.format(s.date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">{t('1RM nach Epley: Gewicht × (1 + Wiederholungen / 30). Aufwärm-Sets zählen nicht.')}</p>
        </div>
      )
    }

    // Diagramme: ein Punkt pro Training, älteste zuerst.
    const asc = recent([...sessions].reverse())
    const series = (pick: (s: (typeof asc)[number]) => number) =>
      asc.map((s) => ({ t: s.date, v: round1(toUnit(pick(s), unit)) }))
    const fmt = (v: number) => `${fmtNum(v)} ${unit}`
    return (
      <div>
        <LineChart title={t('Geschätztes 1RM')} points={series((s) => s.bestE1rm)} format={fmt} />
        <LineChart title={t('Höchstes Gewicht')} points={series((s) => s.maxWeight)} format={fmt} />
        <LineChart title={t('Volumen pro Training')} points={series((s) => s.volume)} format={fmt} />
      </div>
    )
  })()

  if (!repView || !sessions.length) return weighted
  return (
    <div>
      {weighted}
      <h3 className="detail-section">{t('Ohne Zusatzgewicht')}</h3>
      {repView}
    </div>
  )
}
