import { MUSCLES, MUSCLE_GROUP } from './data/exercises'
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
 * und Gesäss → Beine) zählen nur einmal, mit dem höchsten Gewicht.
 */
export function groupWeights(ex: Exercise | undefined): Map<string, number> {
  const m = new Map<string, number>()
  const add = (group: string | undefined, w: number) => {
    if (group && w > (m.get(group) ?? 0)) m.set(group, w)
  }
  if (!ex) return m
  for (const k of ex.primary) add(MUSCLE_GROUP[k], WEIGHT_PRIMARY)
  for (const k of ex.secondary) add(MUSCLE_GROUP[k], WEIGHT_SECONDARY)
  for (const k of ex.tertiary ?? []) add(MUSCLE_GROUP[k], WEIGHT_TERTIARY)
  // Eigene Übungen und solche ohne Muskelangaben: Muskelgruppe der Übung als Hauptmuskel.
  if (!m.size) add(ex.muscle, WEIGHT_PRIMARY)
  return m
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
    if (!acc) continue
    for (const e of w.exercises) {
      const n = e.sets.filter((s) => s.type !== 'warmup').length
      if (!n) continue
      for (const [group, weight] of groupWeights(exMap.get(e.exerciseId))) acc[group] = (acc[group] ?? 0) + n * weight
    }
  }
  return result
}

/** Muskelgruppen für die Anzeige; «Sonstige» nur, wenn dort Sätze vorkommen. */
export const groupsIn = (data: Iterable<Record<string, number>>): string[] => {
  const extra = new Set<string>()
  for (const r of data) for (const g of Object.keys(r)) if (!(MUSCLES as readonly string[]).includes(g)) extra.add(g)
  return [...MUSCLES, ...extra]
}
