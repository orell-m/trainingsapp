import { MUSCLES, muscleGroupOf } from './data/exercises'
import type { Exercise, Workout } from './types'

/** Montag 00:00 (Ortszeit) der Woche, in die der Zeitpunkt fällt. */
export function weekStart(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.getTime()
}

/** Montage der letzten n Wochen (älteste zuerst, die aktuelle Woche zuletzt). */
export function lastWeeks(now: number, n: number): number[] {
  const current = new Date(weekStart(now))
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(current)
    d.setDate(d.getDate() - 7 * (n - 1 - i))
    return d.getTime()
  })
}

/** Anzahl Trainings pro Woche; Schlüssel ist der Montag der Woche. */
export function workoutsPerWeek(workouts: Workout[], weeks: number[]): number[] {
  const counts = new Map(weeks.map((w) => [w, 0]))
  for (const w of workouts) {
    const k = weekStart(w.startedAt)
    if (counts.has(k)) counts.set(k, counts.get(k)! + 1)
  }
  return weeks.map((w) => counts.get(w)!)
}

/**
 * Gewicht eines Satzes pro Muskelstufe (Pelland et al. 2024: Diese Zählweise sagt das
 * Muskelwachstum am besten vorher). Leicht beteiligte (tertiäre) Muskeln zählen nicht.
 */
export const WEIGHT_PRIMARY = 1
export const WEIGHT_SECONDARY = 0.5

/**
 * Muskelgruppe → Gewicht eines Satzes dieser Übung: Hauptmuskel 1, sekundär 0.5, tertiär 0.
 * Pro Gruppe zählt nur das höchste Gewicht (zwei Hauptmuskeln derselben Gruppe zählen einmal 1).
 * Eigene Übungen ohne Muskelangaben: ihre Muskelgruppe zählt 1.
 */
export function groupWeights(ex: Exercise | undefined): Map<string, number> {
  const m = new Map<string, number>()
  if (!ex) return m
  const add = (key: string, w: number) => {
    const g = muscleGroupOf(key, ex)
    if (g && w > (m.get(g) ?? 0)) m.set(g, w)
  }
  for (const k of ex.primary) add(k, WEIGHT_PRIMARY)
  if (!m.size && ex.muscle) m.set(ex.muscle, WEIGHT_PRIMARY)
  for (const k of ex.secondary) add(k, WEIGHT_SECONDARY)
  return m
}

/** Addiert die gewichteten Sätze eines Trainings (ohne Aufwärm- und Ausreisser-Sätze) zu `acc`. */
function addWorkoutSets(acc: Record<string, number>, w: Workout, exMap: Map<string, Exercise>) {
  for (const e of w.exercises) {
    const n = e.sets.filter((s) => s.type !== 'warmup' && !s.outlier).length
    if (!n) continue
    for (const [group, w] of groupWeights(exMap.get(e.exerciseId))) acc[group] = (acc[group] ?? 0) + n * w
  }
}

/** Gewichtete Sätze pro Muskelgruppe und Woche (Aufwärm-Sätze zählen nicht). */
export function setsPerGroupByWeek(
  workouts: Workout[],
  exMap: Map<string, Exercise>,
  weeks: number[],
): Map<number, Record<string, number>> {
  const result = new Map<number, Record<string, number>>(weeks.map((w) => [w, {}]))
  for (const w of workouts) {
    const acc = result.get(weekStart(w.startedAt))
    if (acc) addWorkoutSets(acc, w, exMap)
  }
  return result
}

/** Gewichtete Sätze pro Muskelgruppe für Trainings mit Beginn in [from, to). */
export function setsPerGroupInRange(
  workouts: Workout[],
  exMap: Map<string, Exercise>,
  from: number,
  to: number,
): Record<string, number> {
  const acc: Record<string, number> = {}
  for (const w of workouts) if (w.startedAt >= from && w.startedAt < to) addWorkoutSets(acc, w, exMap)
  return acc
}

/** Mitternacht (Ortszeit) des Tages, `daysBack` Tage vor dem Zeitpunkt. */
export function dayStart(t: number, daysBack = 0): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - daysBack)
  return d.getTime()
}

/**
 * Serie: Wochen in Folge mit mindestens einem Training. Die laufende Woche zählt mit, sobald sie ein
 * Training hat; ist sie noch leer, reisst die Serie nicht ab, sondern zählt ab der letzten Woche.
 */
export function workoutStreak(workouts: Workout[], thisWeek: number): number {
  const active = new Set(workouts.map((w) => weekStart(w.startedAt)))
  const cursor = new Date(thisWeek)
  if (!active.has(cursor.getTime())) cursor.setDate(cursor.getDate() - 7)
  let n = 0
  while (active.has(cursor.getTime())) {
    n++
    cursor.setDate(cursor.getDate() - 7)
  }
  return n
}

/** Gruppen, die nur erscheinen, wenn im Zeitraum Sätze dafür vorkommen. */
const ONLY_WHEN_TRAINED = new Set(['Rotatorenmanschette'])

/** Muskelgruppen für die Anzeige; Rotatorenmanschette und «Sonstige» nur, wenn dort Sätze vorkommen. */
export const groupsIn = (data: Iterable<Record<string, number>>): string[] => {
  const seen = new Set<string>()
  for (const r of data) for (const [g, v] of Object.entries(r)) if (v > 0) seen.add(g)
  const fixed = MUSCLES.filter((g) => !ONLY_WHEN_TRAINED.has(g) || seen.has(g))
  return [...fixed, ...[...seen].filter((g) => !(MUSCLES as readonly string[]).includes(g))]
}
