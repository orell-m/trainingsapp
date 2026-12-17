import { MUSCLES, muscleGroupOf } from './data/exercises'
import type { Exercise, ExerciseEntry, Workout } from './types'
import { isWorkSet } from './utils'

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
 * Gewicht eines Satzes pro Muskelstufe. Haupt 1 und sekundär 0.5: Pelland et al. 2025, diese Zählweise
 * sagt das Muskelwachstum am besten vorher. 0.25 für leicht beteiligte Muskeln ist eine Konvention
 * (nicht empirisch geprüft) und gilt nur für von Hand geprüfte Zuteilungen (`minor`); die automatisch
 * abgeleiteten tertiären Muskeln zählen 0.
 */
const WEIGHT_PRIMARY = 1
const WEIGHT_SECONDARY = 0.5
const WEIGHT_MINOR = 0.25

/**
 * Muskelgruppe → Gewicht eines Satzes dieser Übung: Hauptmuskel 1, sekundär 0.5, minor 0.25, tertiär 0.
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
  for (const k of ex.minor ?? []) add(k, WEIGHT_MINOR)
  return m
}

/** Gezählte Sätze einer Muskelgruppe in einem Zeitraum. */
export interface GroupSets {
  /** Gewichtete Sätze nach dem Deckel pro Training. */
  total: number
  /** Anteil davon aus Sätzen mit Gewicht 1 (Hauptmuskel); der Rest ist indirekt. */
  direct: number
  /** In mindestens einem Training lag die Gruppe über SESSION_CAP. */
  capped: boolean
}
export type SetsByGroup = Record<string, GroupSets>

/** Gezählte Sätze einer Gruppe, 0 wenn sie fehlt. */
export const setsOf = (r: SetsByGroup | undefined, group: string): number => r?.[group]?.total ?? 0

/**
 * Pro Training und Muskelgruppe zählen die ersten SESSION_CAP gewichteten Sätze voll, weitere nur
 * halb (Remmert et al. 2026: über ca. 11 fraktionale Sätze pro Einheit kein Zusatznutzen nachweisbar).
 */
export const SESSION_CAP = 10
const OVER_CAP_WEIGHT = 0.5
const capSession = (x: number) => Math.min(x, SESSION_CAP) + Math.max(0, x - SESSION_CAP) * OVER_CAP_WEIGHT

/**
 * Gewichtete Sätze pro Muskelgruppe für eine Liste von Übungen (ein Training oder eine Routine), ohne
 * Aufwärm- und Ausreisser-Sätze: zuerst pro Gruppe über alle Übungen aufsummieren, dann deckeln. Der
 * direkte Anteil wird im selben Verhältnis gekürzt.
 */
export function setsPerGroupForExercises(exercises: ExerciseEntry[], exMap: Map<string, Exercise>): SetsByGroup {
  const session = new Map<string, { total: number; direct: number }>()
  for (const e of exercises) {
    const n = e.sets.filter(isWorkSet).length
    if (!n) continue
    for (const [group, weight] of groupWeights(exMap.get(e.exerciseId))) {
      const s = session.get(group) ?? { total: 0, direct: 0 }
      s.total += n * weight
      if (weight === WEIGHT_PRIMARY) s.direct += n
      session.set(group, s)
    }
  }
  const result: SetsByGroup = {}
  for (const [group, s] of session) {
    const counted = capSession(s.total)
    result[group] = {
      total: counted,
      direct: s.total ? (s.direct * counted) / s.total : 0,
      capped: s.total > SESSION_CAP,
    }
  }
  return result
}

/** Addiert die gewichteten Sätze eines Trainings zu `acc`. */
function addWorkoutSets(acc: SetsByGroup, w: Workout, exMap: Map<string, Exercise>) {
  for (const [group, s] of Object.entries(setsPerGroupForExercises(w.exercises, exMap))) {
    const a = (acc[group] ??= { total: 0, direct: 0, capped: false })
    a.total += s.total
    a.direct += s.direct
    if (s.capped) a.capped = true
  }
}

/** Gewichtete Sätze pro Muskelgruppe und Woche (Aufwärm-Sätze zählen nicht). */
export function setsPerGroupByWeek(
  workouts: Workout[],
  exMap: Map<string, Exercise>,
  weeks: number[],
): Map<number, SetsByGroup> {
  const result = new Map<number, SetsByGroup>(weeks.map((w) => [w, {}]))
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
): SetsByGroup {
  const acc: SetsByGroup = {}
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
export const groupsIn = (data: Iterable<SetsByGroup>): string[] => {
  const seen = new Set<string>()
  for (const r of data) for (const [g, v] of Object.entries(r)) if (v.total > 0) seen.add(g)
  const fixed = MUSCLES.filter((g) => !ONLY_WHEN_TRAINED.has(g) || seen.has(g))
  return [...fixed, ...[...seen].filter((g) => !(MUSCLES as readonly string[]).includes(g))]
}
