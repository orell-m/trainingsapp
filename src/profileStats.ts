import { MUSCLES, muscleGroupOf } from './data/exercises'
import type { Exercise, Workout } from './types'

/** Gewicht eines Satzes pro Muskel: Hauptmuskel voll, Nebenmuskel halb, leicht beteiligter Muskel ein Viertel. */
export const WEIGHT_PRIMARY = 1
export const WEIGHT_SECONDARY = 0.5
export const WEIGHT_TERTIARY = 0.25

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
 * Muskelgruppe → Gewicht für eine Übung. Mehrere Muskeln derselben Gruppe (z. B. Quadrizeps
 * und Gesäss → Hüfte) zählen nur einmal, mit dem höchsten Gewicht.
 */
export function groupWeights(ex: Exercise | undefined): Map<string, number> {
  const m = new Map<string, number>()
  const add = (group: string | undefined, w: number) => {
    if (group && w > (m.get(group) ?? 0)) m.set(group, w)
  }
  if (!ex) return m
  for (const k of ex.primary) add(muscleGroupOf(k, ex), WEIGHT_PRIMARY)
  for (const k of ex.secondary) add(muscleGroupOf(k, ex), WEIGHT_SECONDARY)
  for (const k of ex.tertiary ?? []) add(muscleGroupOf(k, ex), WEIGHT_TERTIARY)
  // Eigene Übungen und solche ohne Muskelangaben: Muskelgruppe der Übung als Hauptmuskel.
  if (!m.size) add(ex.muscle, WEIGHT_PRIMARY)
  return m
}

/** Addiert die gewichteten Sätze eines Trainings (ohne Aufwärm-Sätze) zu `acc`. */
function addWorkoutSets(acc: Record<string, number>, w: Workout, exMap: Map<string, Exercise>) {
  for (const e of w.exercises) {
    const n = e.sets.filter((s) => s.type !== 'warmup' && !s.outlier).length
    if (!n) continue
    for (const [group, weight] of groupWeights(exMap.get(e.exerciseId))) acc[group] = (acc[group] ?? 0) + n * weight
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

/** Muskelgruppen für die Anzeige; «Sonstige» nur, wenn dort Sätze vorkommen. */
export const groupsIn = (data: Iterable<Record<string, number>>): string[] => {
  const extra = new Set<string>()
  for (const r of data) for (const g of Object.keys(r)) if (!(MUSCLES as readonly string[]).includes(g)) extra.add(g)
  return [...MUSCLES, ...extra]
}
