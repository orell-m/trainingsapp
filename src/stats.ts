import type { SetEntry, Workout } from './types'
import { isWorkSet } from './utils'

/** Geschätztes 1RM nach Epley: Gewicht × (1 + Wdh / 30); bei einer Wiederholung das Gewicht selbst. */
export const e1rm = (weight: number, reps: number) => (reps <= 1 ? weight : weight * (1 + reps / 30))

/** Ein gezählter Satz (Gewicht in kg) samt Herkunft. */
export interface StatSet {
  id: string
  weight: number
  reps: number
  type: SetEntry['type']
  workoutId: string
  date: number
}

export interface Session {
  workoutId: string
  date: number
  location?: string
  sets: StatSet[]
  /** Summe Gewicht × Wiederholungen. */
  volume: number
  maxWeight: number
  bestE1rm: number
}

/**
 * Griff-Filter für die Auswertungen: undefined = alle Griffe zusammen, null = nur Einträge ohne Griff,
 * sonst nur dieser Griff.
 */
export type GripFilter = string | null | undefined

const isEntry = (e: { exerciseId: string; grip?: string }, exerciseId: string, grip: GripFilter) =>
  e.exerciseId === exerciseId && (grip === undefined || (e.grip ?? null) === grip)

/** Ein Satz zählt, wenn Gewicht und Wiederholungen da sind; Aufwärm-Sets und Ausreisser zählen nicht. */
const counts = (s: SetEntry) =>
  isWorkSet(s) && s.weight != null && s.weight > 0 && s.reps != null && s.reps > 0

/** Trainings, in denen die Übung vorkommt (mit mindestens einem zählenden Satz), neueste zuerst. */
export function exerciseSessions(workouts: Workout[], exerciseId: string, grip?: GripFilter): Session[] {
  const sessions: Session[] = []
  for (const w of workouts) {
    const sets: StatSet[] = w.exercises
      .filter((e) => isEntry(e, exerciseId, grip))
      .flatMap((e) => e.sets)
      .filter(counts)
      .map((s) => ({
        id: s.id,
        weight: s.weight!,
        reps: s.reps!,
        type: s.type,
        workoutId: w.id,
        date: w.startedAt,
      }))
    if (!sets.length) continue
    sessions.push({
      workoutId: w.id,
      date: w.startedAt,
      location: w.location,
      sets,
      volume: sets.reduce((n, s) => n + s.weight * s.reps, 0),
      maxWeight: Math.max(...sets.map((s) => s.weight)),
      bestE1rm: Math.max(...sets.map((s) => e1rm(s.weight, s.reps))),
    })
  }
  return sessions.sort((a, b) => b.date - a.date)
}

export interface Records {
  /** Satz mit dem höchsten geschätzten 1RM. */
  bestE1rm: StatSet | null
  /** Satz mit dem höchsten Gewicht (bei Gleichstand mehr Wiederholungen, dann neuer). */
  maxWeight: StatSet | null
  /** Pro Wiederholungszahl der Satz mit dem höchsten Gewicht, aufsteigend nach Wiederholungen. */
  perReps: StatSet[]
}

/** true, wenn a besser ist als b (höheres Gewicht, dann mehr Wiederholungen, dann neuer). */
const heavier = (a: StatSet, b: StatSet) =>
  a.weight !== b.weight ? a.weight > b.weight : a.reps !== b.reps ? a.reps > b.reps : a.date > b.date

export function exerciseRecords(sessions: Session[]): Records {
  let bestE1rm: StatSet | null = null
  let maxWeight: StatSet | null = null
  const byReps = new Map<number, StatSet>()
  for (const s of sessions.flatMap((x) => x.sets)) {
    if (!bestE1rm || e1rm(s.weight, s.reps) > e1rm(bestE1rm.weight, bestE1rm.reps)) bestE1rm = s
    if (!maxWeight || heavier(s, maxWeight)) maxWeight = s
    const cur = byReps.get(s.reps)
    if (!cur || s.weight > cur.weight || (s.weight === cur.weight && s.date > cur.date)) byReps.set(s.reps, s)
  }
  return { bestE1rm, maxWeight, perReps: [...byReps.values()].sort((a, b) => a.reps - b.reps) }
}

// --- Zeit-Übungen (Sätze nur mit Sekunden) ------------------------------------

export interface TimeSet {
  id: string
  seconds: number
  type: SetEntry['type']
  workoutId: string
  date: number
}

export interface TimeSession {
  workoutId: string
  date: number
  location?: string
  sets: TimeSet[]
  /** Summe aller Sätze in Sekunden. */
  total: number
  /** Längster Einzelsatz in Sekunden. */
  best: number
}

/** Trainings mit dieser Zeit-Übung, neueste zuerst. Aufwärm-Sets zählen nicht. */
export function exerciseTimeSessions(workouts: Workout[], exerciseId: string, grip?: GripFilter): TimeSession[] {
  const sessions: TimeSession[] = []
  for (const w of workouts) {
    const sets: TimeSet[] = w.exercises
      .filter((e) => isEntry(e, exerciseId, grip))
      .flatMap((e) => e.sets)
      .filter((s) => isWorkSet(s) && s.seconds != null && s.seconds > 0)
      .map((s) => ({ id: s.id, seconds: s.seconds!, type: s.type, workoutId: w.id, date: w.startedAt }))
    if (!sets.length) continue
    sessions.push({
      workoutId: w.id,
      date: w.startedAt,
      location: w.location,
      sets,
      total: sets.reduce((n, s) => n + s.seconds, 0),
      best: Math.max(...sets.map((s) => s.seconds)),
    })
  }
  return sessions.sort((a, b) => b.date - a.date)
}

export interface TimeRecords {
  /** Längster Einzelsatz (bei Gleichstand der neuere). */
  longest: TimeSet | null
  /** Training mit der meisten Gesamtzeit. */
  mostTotal: TimeSession | null
}

export function exerciseTimeRecords(sessions: TimeSession[]): TimeRecords {
  let longest: TimeSet | null = null
  let mostTotal: TimeSession | null = null
  for (const s of sessions) {
    for (const x of s.sets) if (!longest || x.seconds > longest.seconds || (x.seconds === longest.seconds && x.date > longest.date)) longest = x
    if (!mostTotal || s.total > mostTotal.total) mostTotal = s
  }
  return { longest, mostTotal }
}

// --- Übungen mit Körpergewicht (Sätze nur mit Wiederholungen) ------------------

export interface RepSet {
  id: string
  reps: number
  type: SetEntry['type']
  workoutId: string
  date: number
}

export interface RepSession {
  workoutId: string
  date: number
  location?: string
  sets: RepSet[]
  /** Summe aller Wiederholungen. */
  total: number
  /** Meiste Wiederholungen in einem Satz. */
  best: number
}

/** Trainings mit Sätzen ohne Gewicht (Körpergewicht), neueste zuerst. Aufwärm-Sets zählen nicht. */
export function exerciseRepSessions(workouts: Workout[], exerciseId: string, grip?: GripFilter): RepSession[] {
  const sessions: RepSession[] = []
  for (const w of workouts) {
    const sets: RepSet[] = w.exercises
      .filter((e) => isEntry(e, exerciseId, grip))
      .flatMap((e) => e.sets)
      .filter((s) => isWorkSet(s) && !(s.weight != null && s.weight > 0) && s.reps != null && s.reps > 0)
      .map((s) => ({ id: s.id, reps: s.reps!, type: s.type, workoutId: w.id, date: w.startedAt }))
    if (!sets.length) continue
    sessions.push({
      workoutId: w.id,
      date: w.startedAt,
      location: w.location,
      sets,
      total: sets.reduce((n, s) => n + s.reps, 0),
      best: Math.max(...sets.map((s) => s.reps)),
    })
  }
  return sessions.sort((a, b) => b.date - a.date)
}

export interface RepRecords {
  /** Meiste Wiederholungen in einem Satz (bei Gleichstand der neuere). */
  mostReps: RepSet | null
  /** Training mit den meisten Wiederholungen insgesamt. */
  mostTotal: RepSession | null
}

export function exerciseRepRecords(sessions: RepSession[]): RepRecords {
  let mostReps: RepSet | null = null
  let mostTotal: RepSession | null = null
  for (const s of sessions) {
    for (const x of s.sets) if (!mostReps || x.reps > mostReps.reps || (x.reps === mostReps.reps && x.date > mostReps.date)) mostReps = x
    if (!mostTotal || s.total > mostTotal.total) mostTotal = s
  }
  return { mostReps, mostTotal }
}
