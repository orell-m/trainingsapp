// Auswertungen für die Bereiche «Fortschritt» und «Befinden» im Profil.
import { weekStart } from './profileStats'
import { exerciseRepSessions, exerciseSessions } from './stats'
import type { Exercise, Workout } from './types'
import { DAY_MS } from './utils'

/** Eine Übung ist immer Übung + Griff; Einträge ohne Griff bilden eine eigene Gruppe. */
export interface ExerciseRef {
  exerciseId: string
  grip?: string
}

/** 'e1rm': geschätztes 1RM in kg; 'reps': meiste Wiederholungen in einem Satz (Übung ohne Gewicht). */
export type ValueKind = 'e1rm' | 'reps'

/** Schlüssel wie in prs.ts: `exerciseId` bzw. `exerciseId|grip`. */
export const refKey = (e: ExerciseRef) => (e.grip ? `${e.exerciseId}|${e.grip}` : e.exerciseId)

interface Unit {
  date: number
  value: number
}

interface Series extends ExerciseRef {
  kind: ValueKind
  /** Ein Wert pro Training, älteste zuerst. */
  units: Unit[]
}

const finished = (workouts: Workout[]) => workouts.filter((w) => w.finishedAt != null)

/** Werte je Training für jede Übung der Trainings in `from`, berechnet aus allen Trainings in `all`. */
function seriesOf(all: Workout[], from: Workout[], exMap: Map<string, Exercise>): Series[] {
  const refs = new Map<string, ExerciseRef>()
  for (const w of from) {
    for (const e of w.exercises) {
      if (exMap.get(e.exerciseId)?.tracking === 'time') continue
      refs.set(refKey(e), { exerciseId: e.exerciseId, grip: e.grip })
    }
  }
  const result: Series[] = []
  for (const ref of refs.values()) {
    // Nur Trainings mit dieser Übung durchsuchen.
    const own = all.filter((w) => w.exercises.some((e) => e.exerciseId === ref.exerciseId))
    const weighted = exerciseSessions(own, ref.exerciseId, ref.grip ?? null)
    // Hat eine Übung Sätze mit und ohne Gewicht, gilt die Gewichtsvariante.
    const units: Unit[] = weighted.length
      ? weighted.map((s) => ({ date: s.date, value: s.bestE1rm }))
      : exerciseRepSessions(own, ref.exerciseId, ref.grip ?? null).map((s) => ({ date: s.date, value: s.best }))
    if (!units.length) continue
    result.push({ ...ref, kind: weighted.length ? 'e1rm' : 'reps', units: units.reverse() })
  }
  return result
}

const bestOf = (units: Unit[]) => Math.max(...units.map((u) => u.value))
const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null)

/** Einheiten, die für «zuletzt» zählen. */
const STALL_SESSIONS = 5
/** Mindestens so viele Einheiten, damit es etwas zum Vergleichen gibt. */
const STALL_MIN_SESSIONS = 6
/** Stillstand nur bei Übungen, die in den letzten 2 Monaten mehr als 2-mal gemacht wurden. */
const STALL_RECENT_DAYS = 61
const STALL_MIN_RECENT = 3
/** Und die letzte Einheit liegt höchstens so viele Tage zurück (letzter Monat). */
const STALL_LAST_DAYS = 31
/** Vergleichswert: bester Wert der Einheiten in den 3 Monaten vor den letzten 5 (nicht der Bestwert aller Zeiten). */
const STALL_BASELINE_DAYS = 91
/** Bis 0.5 % über dem Vergleichswert zählt nicht als Fortschritt. */
const STALL_TOLERANCE = 1.005

export interface Stall extends ExerciseRef {
  kind: ValueKind
  /** Bester Wert in den 3 Monaten vor den letzten 5 Einheiten. */
  best: number
  /** Datum der ersten der letzten 5 Einheiten. */
  since: number
  /** Datum der letzten Einheit. */
  last: number
  sessions: number
}

/**
 * Übungen, die in den letzten 5 Einheiten nicht über den besten Wert der 3 Monate davor hinauskamen,
 * zuletzt trainierte zuerst. Ein alter Spitzenwert (z. B. vor einer Pause) hält eine Übung so nicht dauerhaft im Stillstand.
 */
export function stagnation(workouts: Workout[], exMap: Map<string, Exercise>, now: number): Stall[] {
  const done = finished(workouts)
  const result: Stall[] = []
  for (const s of seriesOf(done, done, exMap)) {
    if (s.units.length < STALL_MIN_SESSIONS) continue
    if (now - s.units[s.units.length - 1].date > STALL_LAST_DAYS * DAY_MS) continue
    if (s.units.filter((u) => now - u.date <= STALL_RECENT_DAYS * DAY_MS).length < STALL_MIN_RECENT) continue
    const recent = s.units.slice(-STALL_SESSIONS)
    const from = recent[0].date - STALL_BASELINE_DAYS * DAY_MS
    const baseline = s.units.slice(0, -STALL_SESSIONS).filter((u) => u.date >= from)
    // Keine Einheit in den 3 Monaten davor (z. B. nach langer Pause): nichts zum Vergleichen.
    if (!baseline.length) continue
    const best = bestOf(baseline)
    if (bestOf(recent) > best * STALL_TOLERANCE) continue
    result.push({ exerciseId: s.exerciseId, grip: s.grip, kind: s.kind, best, since: recent[0].date, last: recent[recent.length - 1].date, sessions: STALL_SESSIONS })
  }
  // Gleiches Datum (selbes Training): längster Stillstand zuerst.
  return result.sort((a, b) => b.last - a.last || a.since - b.since)
}

/** Aus so vielen letzten Trainings stammt die Übungsmenge der Progression. */
const PROGRESS_WORKOUTS = 10
/** Start- und Endwert sind jeweils der beste Wert aus so vielen Einheiten. */
const PROGRESS_SESSIONS = 2

export interface ProgressItem extends ExerciseRef {
  kind: ValueKind
  /** Endwert / Startwert − 1. */
  change: number
  from: number
  to: number
}

export interface Progression {
  items: ProgressItem[]
  average: number | null
  /** Übungen ohne Vergleichswert. */
  skipped: number
}

/** Veränderung der zuletzt trainierten Übungen gegenüber dem Stand vor `periodDays` Tagen. */
export function progression(
  workouts: Workout[],
  exMap: Map<string, Exercise>,
  periodDays: number,
  now: number,
): Progression {
  const done = finished(workouts)
  const latest = [...done].sort((a, b) => b.startedAt - a.startedAt).slice(0, PROGRESS_WORKOUTS)
  const start = now - periodDays * DAY_MS
  const items: ProgressItem[] = []
  let skipped = 0
  for (const s of seriesOf(done, latest, exMap)) {
    const before = s.units.filter((u) => u.date < start)
    if (!before.length || s.units[s.units.length - 1].date < start) {
      skipped++
      continue
    }
    const from = bestOf(before.slice(-PROGRESS_SESSIONS))
    const to = bestOf(s.units.slice(-PROGRESS_SESSIONS))
    items.push({ exerciseId: s.exerciseId, grip: s.grip, kind: s.kind, change: to / from - 1, from, to })
  }
  items.sort((a, b) => b.change - a.change)
  return { items, average: mean(items.map((i) => i.change)), skipped }
}

export const WELLBEING_FIELDS = ['rpe', 'rating', 'energy'] as const
export type WellbeingField = (typeof WELLBEING_FIELDS)[number]
/** Mittelwerte je Feld; null, wenn es keine Werte gibt. */
export type WellbeingMeans = Record<WellbeingField, number | null>

/** Ab so vielen Trainings mit Energie und Bewertung ist der Zusammenhang aussagekräftig genug. */
const MIN_PAIRS = 10

const meansOf = (workouts: Workout[]): WellbeingMeans => {
  const of = (field: WellbeingField) => mean(workouts.map((w) => w.review?.[field]).filter((v) => v != null))
  return { rpe: of('rpe'), rating: of('rating'), energy: of('energy') }
}

export interface Wellbeing {
  /** In derselben Reihenfolge wie die übergebenen Wochen. */
  weeks: ({ week: number } & WellbeingMeans)[]
  /** Mittelwerte der letzten `periodDays` Tage und der gleich langen Spanne davor. */
  recent: WellbeingMeans
  before: WellbeingMeans
  ratingByEnergy: { energy: number; rating: number | null; count: number }[]
  enough: boolean
  /** Es gibt mindestens eine Rückmeldung mit einem Wert. */
  any: boolean
}

/** Anstrengung, Bewertung und Energie aus den Rückmeldungen am Ende der Trainings. */
export function wellbeing(workouts: Workout[], weeks: number[], periodDays: number, now: number): Wellbeing {
  const done = finished(workouts)
  const between = (from: number, to: number) => done.filter((w) => w.startedAt > from && w.startedAt <= to)
  const recentStart = now - periodDays * DAY_MS
  const paired = done.filter((w) => w.review?.energy != null && w.review.rating != null)
  return {
    weeks: weeks.map((week) => ({ week, ...meansOf(done.filter((w) => weekStart(w.startedAt) === week)) })),
    recent: meansOf(between(recentStart, now)),
    before: meansOf(between(recentStart - periodDays * DAY_MS, recentStart)),
    ratingByEnergy: [1, 2, 3, 4, 5].map((energy) => {
      const ratings = paired.filter((w) => w.review!.energy === energy).map((w) => w.review!.rating!)
      return { energy, rating: mean(ratings), count: ratings.length }
    }),
    enough: paired.length >= MIN_PAIRS,
    any: done.some((w) => WELLBEING_FIELDS.some((f) => w.review?.[f] != null)),
  }
}
