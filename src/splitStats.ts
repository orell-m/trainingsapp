import { VOLUME_LANDMARKS, zoneOf, type VolumeZone } from './data/volumeLandmarks'
import { lastWeeks, setsPerGroupForExercises, workoutsPerWeek, type SetsByGroup } from './profileStats'
import type { Exercise, Template, Workout } from './types'

/** Gewichtete Sätze pro Muskelgruppe einer Routine, gezählt wie ein Training (ohne Aufwärmsätze, mit Deckel). */
export const routineSets = (template: Template, exMap: Map<string, Exercise>): SetsByGroup =>
  setsPerGroupForExercises(template.exercises, exMap)

/** Die n Muskelgruppen mit den meisten Sätzen (Gleichstand: Reihenfolge der Einträge), nur mit Sätzen > 0. */
export function topGroups(sets: SetsByGroup, n = 3): { group: string; sets: number }[] {
  return Object.entries(sets)
    .filter(([, v]) => v.total > 0)
    .map(([group, v]) => ({ group, sets: v.total }))
    .sort((a, b) => b.sets - a.sets)
    .slice(0, n)
}

export interface SplitGroup {
  /** Gewichtete Sätze aller Routinen einmal durchgetrainiert. */
  perCycle: number
  /** Hochgerechnet auf eine Woche. */
  perWeek: number
  /** Volumenstufe; fehlt bei Gruppen ohne Richtwerte. */
  zone?: VolumeZone
}

/**
 * Sätze pro Muskelgruppe eines Splits (Routinen eines Ordners). Ein Durchgang ist jede Routine einmal;
 * Wochenwert = Durchgang × perWeek ÷ Anzahl Routinen mit Sätzen. Alle Gruppen aus VOLUME_LANDMARKS
 * kommen vor, auch mit 0 Sätzen.
 */
export function splitSets(
  templates: Template[],
  exMap: Map<string, Exercise>,
  perWeek: number,
): Record<string, SplitGroup> {
  const cycle: Record<string, number> = {}
  let routines = 0
  for (const tpl of templates) {
    const sets = routineSets(tpl, exMap)
    let any = false
    for (const [g, v] of Object.entries(sets)) {
      cycle[g] = (cycle[g] ?? 0) + v.total
      if (v.total > 0) any = true
    }
    if (any) routines++
  }
  const factor = routines ? perWeek / routines : 0
  const result: Record<string, SplitGroup> = {}
  for (const g of new Set([...Object.keys(VOLUME_LANDMARKS), ...Object.keys(cycle)])) {
    const perCycle = cycle[g] ?? 0
    const week = perCycle * factor
    const r = VOLUME_LANDMARKS[g]
    result[g] = r ? { perCycle, perWeek: week, zone: zoneOf(week, r) } : { perCycle, perWeek: week }
  }
  return result
}

/**
 * Gerundeter Mittelwert der Trainings pro Woche aus den letzten 4 abgeschlossenen Wochen (die laufende
 * zählt nicht), begrenzt auf 1–7; ohne Trainings in dieser Zeit null.
 */
export function defaultPerWeek(workouts: Workout[], now: number): number | null {
  const weeks = lastWeeks(now, 5).slice(0, 4)
  const total = workoutsPerWeek(workouts, weeks).reduce((a, b) => a + b, 0)
  if (!total) return null
  return Math.min(7, Math.max(1, Math.round(total / weeks.length)))
}
