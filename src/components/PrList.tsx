import type { Pr } from '../prs'
import type { WeightUnit } from '../types'
import { useExerciseMap, useStore } from '../store'
import { fmtNum, fmtSeconds } from '../utils'
import { resolvePrefs, toUnit } from '../weights'

/** Liste von PRs mit Übungsnamen, z. B. "Neues 1RM: 61 kg (50 kg × 8)". */
export function PrList({ prs, unit: workoutUnit }: { prs: Pr[]; unit?: WeightUnit }) {
  const exMap = useExerciseMap()
  const allPrefs = useStore((s) => s.exercisePrefs)
  return (
    <ul className="pr-list">
      {prs.map((p, i) => {
        const ex = exMap.get(p.exerciseId)
        const unit = workoutUnit ?? resolvePrefs(ex, allPrefs[p.exerciseId]).unit
        const w = (kg: number) => `${fmtNum(Math.round((toUnit(kg, unit) ?? 0) * 10) / 10)} ${unit}`
        let text = ''
        if (p.kind === 'e1rm') text = `Neues 1RM: ${w(p.e1rm!)} (${w(p.weight!)} × ${p.reps})`
        else if (p.kind === 'repsAtWeight') text = `Mehr Wdh. bei ${w(p.weight!)}: ${p.reps} (bisher ${p.previous})`
        else if (p.kind === 'reps') text = `Neuer Wiederholungsrekord: ${p.reps} (bisher ${p.previous})`
        else text = `Neue Bestzeit: ${fmtSeconds(p.seconds!)} (bisher ${fmtSeconds(p.previous!)})`
        return (
          <li key={i}>
            <strong>{ex?.name ?? 'Übung'}</strong>
            <span>{text}</span>
          </li>
        )
      })}
    </ul>
  )
}
