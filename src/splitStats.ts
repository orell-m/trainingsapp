import { VOLUME_LANDMARKS, zoneOf, type VolumeZone } from './data/volumeLandmarks'
import { dayStart, lastWeeks, setsPerGroupForExercises, workoutsPerWeek, type SetsByGroup } from './profileStats'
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

/** Anzahl Wochentage im Wochenplan (Index 0 = Montag … 6 = Sonntag). */
export const WEEK_DAYS = 7

/** Hat der Plan mindestens einen belegten Tag, der zu einer Routine der Liste passt? */
export function hasSchedule(schedule: (string | null)[] | undefined, templates: Template[]): boolean {
  if (!schedule) return false
  const ids = new Set(templates.map((tpl) => tpl.id))
  return schedule.some((id) => id != null && ids.has(id))
}

/** Wie oft pro Woche jede Routine laut Wochenplan dran ist; unbekannte IDs (nicht im Ordner) zählen nicht. */
export function scheduleCounts(schedule: (string | null)[] | undefined, templates: Template[]): Record<string, number> {
  const counts: Record<string, number> = {}
  const ids = new Set(templates.map((tpl) => tpl.id))
  for (const id of schedule ?? []) {
    if (id != null && ids.has(id)) counts[id] = (counts[id] ?? 0) + 1
  }
  return counts
}

/** Rückfall ohne Wochenplan: perWeek Trainings gleichmässig auf die Routinen mit Sätzen verteilt. */
export function evenCounts(templates: Template[], exMap: Map<string, Exercise>, perWeek: number): Record<string, number> {
  const withSets = templates.filter((tpl) => topGroups(routineSets(tpl, exMap), 1).length > 0)
  const counts: Record<string, number> = {}
  for (const tpl of withSets) counts[tpl.id] = perWeek / withSets.length
  return counts
}

/**
 * Sätze pro Muskelgruppe eines Splits (Routinen eines Ordners). perCycle: jede Routine einmal.
 * Wochenwert = Σ Sätze der Routine × Häufigkeit pro Woche (counts, Routinen-ID → Anzahl; fehlend = 0).
 * Alle Gruppen aus VOLUME_LANDMARKS kommen vor, auch mit 0 Sätzen.
 */
export function splitSets(
  templates: Template[],
  exMap: Map<string, Exercise>,
  counts: Record<string, number>,
): Record<string, SplitGroup> {
  const cycle: Record<string, number> = {}
  const week: Record<string, number> = {}
  for (const tpl of templates) {
    const n = counts[tpl.id] ?? 0
    for (const [g, v] of Object.entries(routineSets(tpl, exMap))) {
      cycle[g] = (cycle[g] ?? 0) + v.total
      week[g] = (week[g] ?? 0) + v.total * n
    }
  }
  const result: Record<string, SplitGroup> = {}
  for (const g of new Set([...Object.keys(VOLUME_LANDMARKS), ...Object.keys(cycle)])) {
    const perCycle = cycle[g] ?? 0
    const perWeek = week[g] ?? 0
    const r = VOLUME_LANDMARKS[g]
    result[g] = r ? { perCycle, perWeek, zone: zoneOf(perWeek, r) } : { perCycle, perWeek }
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

export type TodayPlan =
  | { kind: 'none' }
  | { kind: 'routine'; template: Template; done: boolean }
  | { kind: 'rest'; next: { template: Template; daysAhead: number } | null }

/** Wochentag-Index mit Montag = 0. */
export const weekdayIndex = (now: number): number => (new Date(now).getDay() + 6) % 7

/**
 * Was laut Wochenplan heute dran ist: eine Routine (mit Hinweis, ob sie heute schon abgeschlossen wurde),
 * ein Ruhetag (mit der nächsten geplanten Routine) oder nichts (kein Plan bzw. keine passende Routine).
 */
export function todayPlan(
  schedule: (string | null)[] | undefined,
  templates: Template[],
  workouts: Workout[],
  now: number,
): TodayPlan {
  if (!hasSchedule(schedule, templates) || !schedule) return { kind: 'none' }
  const byId = new Map(templates.map((tpl) => [tpl.id, tpl]))
  const today = weekdayIndex(now)
  const at = (offset: number) => {
    const id = schedule[(today + offset) % WEEK_DAYS]
    return id != null ? byId.get(id) : undefined
  }
  const current = at(0)
  if (current) {
    const day = dayStart(now)
    const done = workouts.some((w) => w.finishedAt != null && w.templateId === current.id && dayStart(w.startedAt) === day)
    return { kind: 'routine', template: current, done }
  }
  for (let offset = 1; offset < WEEK_DAYS; offset++) {
    const template = at(offset)
    if (template) return { kind: 'rest', next: { template, daysAhead: offset } }
  }
  return { kind: 'rest', next: null }
}
