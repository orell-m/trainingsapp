import type { SetEntry, Workout } from './types'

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

/** Ein Satz zählt, wenn Gewicht und Wiederholungen da sind; Aufwärm-Sets zählen nicht. */
const counts = (s: SetEntry) =>
  s.type !== 'warmup' && s.weight != null && s.weight > 0 && s.reps != null && s.reps > 0

/** Trainings, in denen die Übung vorkommt (mit mindestens einem zählenden Satz), neueste zuerst. */
export function exerciseSessions(workouts: Workout[], exerciseId: string): Session[] {
  const sessions: Session[] = []
  for (const w of workouts) {
    const sets: StatSet[] = w.exercises
      .filter((e) => e.exerciseId === exerciseId)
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
