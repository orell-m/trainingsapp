import { e1rm } from './stats'
import type { Workout } from './types'
import { isWorkSet } from './utils'

/**
 * Persönliche Bestleistungen (PRs). Gezählt werden nur eindeutige Verbesserungen gegenüber früheren
 * Trainings; das erste Training mit einer Übung ist nie ein PR. Aufwärm-Sets zählen nicht.
 * Jeder Griff (z. B. Seil, V-Griff) zählt wie eine eigene Übung; Einträge ohne Griff bilden eine eigene Gruppe.
 *
 * - e1rm: neues geschätztes 1RM (Gewicht und Wiederholungen)
 * - repsAtWeight: bei diesem Gewicht erstmals mehr Wiederholungen als je zuvor – nur, wenn nicht schon
 *   mit mehr Gewicht gleich viele oder mehr Wiederholungen gelungen sind
 * - reps: mehr Wiederholungen in einem Satz (Übung ohne Gewicht)
 * - time: längste Zeit in einem Satz (Zeit-Übung)
 */
export interface Pr {
  exerciseId: string
  grip?: string
  kind: 'e1rm' | 'repsAtWeight' | 'reps' | 'time'
  /** Gewicht in kg (e1rm, repsAtWeight). */
  weight?: number
  reps?: number
  seconds?: number
  e1rm?: number
  /** Bisheriger Bestwert der jeweiligen Art. */
  previous?: number
}

interface State {
  bestE1rm: number
  repsAt: Map<number, number>
  bestReps: number
  bestSeconds: number
}

const wkey = (kg: number) => Math.round(kg * 100)
const EPS = 1e-9

/** PRs je Training, berechnet in einem Durchlauf in zeitlicher Reihenfolge. Schlüssel: Trainings-ID. */
export function computePrs(workouts: Workout[]): Map<string, Pr[]> {
  const result = new Map<string, Pr[]>()
  const states = new Map<string, State>()

  for (const w of [...workouts].sort((a, b) => a.startedAt - b.startedAt)) {
    // Sätze je Übung und Griff über alle Einträge des Trainings sammeln.
    const byEx = new Map<
      string,
      { exerciseId: string; grip?: string; weighted: { w: number; r: number }[]; reps: number[]; secs: number[] }
    >()
    for (const e of w.exercises) {
      const key = e.grip ? `${e.exerciseId}|${e.grip}` : e.exerciseId
      const g = byEx.get(key) ?? { exerciseId: e.exerciseId, grip: e.grip, weighted: [], reps: [], secs: [] }
      for (const s of e.sets) {
        if (!isWorkSet(s)) continue
        if (s.seconds != null && s.seconds > 0) g.secs.push(s.seconds)
        else if (s.reps != null && s.reps > 0) {
          if (s.weight != null && s.weight > 0) g.weighted.push({ w: s.weight, r: s.reps })
          else g.reps.push(s.reps)
        }
      }
      byEx.set(key, g)
    }

    const prs: Pr[] = []
    for (const [key, g] of byEx) {
      const { exerciseId, grip } = g
      const st = states.get(key) ?? { bestE1rm: 0, repsAt: new Map(), bestReps: 0, bestSeconds: 0 }

      if (g.weighted.length) {
        const best = g.weighted.reduce((a, b) => (e1rm(b.w, b.r) > e1rm(a.w, a.r) + EPS ? b : a))
        const hadWeighted = st.bestE1rm > 0
        let e1rmPr: { w: number; r: number } | null = null
        if (hadWeighted && e1rm(best.w, best.r) > st.bestE1rm + EPS) {
          e1rmPr = best
          prs.push({ exerciseId, grip, kind: 'e1rm', weight: best.w, reps: best.r, e1rm: e1rm(best.w, best.r), previous: st.bestE1rm })
        }
        if (hadWeighted) {
          // Pro Gewicht die meisten Wiederholungen dieses Trainings.
          const maxAt = new Map<number, { w: number; r: number }>()
          for (const s of g.weighted) {
            const cur = maxAt.get(wkey(s.w))
            if (!cur || s.r > cur.r) maxAt.set(wkey(s.w), s)
          }
          for (const [k, s] of maxAt) {
            const prev = st.repsAt.get(k)
            if (prev == null || s.r <= prev) continue
            if (e1rmPr && wkey(e1rmPr.w) === k && e1rmPr.r === s.r) continue
            // Schon mit mehr Gewicht gleich viele Wiederholungen geschafft → keine echte Bestleistung.
            let dominated = false
            for (const [pk, pr] of st.repsAt) if (pk > k && pr >= s.r) dominated = true
            if (!dominated) prs.push({ exerciseId, grip, kind: 'repsAtWeight', weight: s.w, reps: s.r, previous: prev })
          }
        }
        for (const s of g.weighted) {
          st.bestE1rm = Math.max(st.bestE1rm, e1rm(s.w, s.r))
          st.repsAt.set(wkey(s.w), Math.max(st.repsAt.get(wkey(s.w)) ?? 0, s.r))
        }
      }

      if (g.reps.length) {
        const best = Math.max(...g.reps)
        if (st.bestReps > 0 && best > st.bestReps) prs.push({ exerciseId, grip, kind: 'reps', reps: best, previous: st.bestReps })
        st.bestReps = Math.max(st.bestReps, best)
      }

      if (g.secs.length) {
        const best = Math.max(...g.secs)
        if (st.bestSeconds > 0 && best > st.bestSeconds) prs.push({ exerciseId, grip, kind: 'time', seconds: best, previous: st.bestSeconds })
        st.bestSeconds = Math.max(st.bestSeconds, best)
      }

      states.set(key, st)
    }
    if (prs.length) result.set(w.id, prs)
  }
  return result
}
