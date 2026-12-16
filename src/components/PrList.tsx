import { t } from '../i18n'
import type { Pr } from '../prs'
import type { WeightUnit } from '../types'
import { useExerciseMap, useStore } from '../store'
import { entryName } from '../data/exercises'
import { fmtSeconds } from '../utils'
import { fmtWeight, resolvePrefs } from '../weights'

/** Liste von PRs mit Übungsnamen, z. B. "Neues 1RM: 61 kg (50 kg × 8)". */
export function PrList({ prs, unit: workoutUnit }: { prs: Pr[]; unit?: WeightUnit }) {
  const exMap = useExerciseMap()
  const allPrefs = useStore((s) => s.exercisePrefs)
  return (
    <ul className="pr-list">
      {prs.map((p, i) => {
        const ex = exMap.get(p.exerciseId)
        const unit = workoutUnit ?? resolvePrefs(ex, allPrefs[p.exerciseId]).unit
        const w = (kg: number) => fmtWeight(kg, unit)
        let text = ''
        if (p.kind === 'e1rm') text = t('Neues 1RM: {value} ({set})', { value: w(p.e1rm!), set: `${w(p.weight!)} × ${p.reps}` })
        else if (p.kind === 'repsAtWeight') text = t('Mehr Wdh. bei {weight}: {n} (bisher {previous})', { weight: w(p.weight!), n: p.reps!, previous: p.previous! })
        else if (p.kind === 'reps') text = t('Neuer Wiederholungsrekord: {n} (bisher {previous})', { n: p.reps!, previous: p.previous! })
        else text = t('Neue Bestzeit: {value} (bisher {previous})', { value: fmtSeconds(p.seconds!), previous: fmtSeconds(p.previous!) })
        return (
          <li key={i}>
            <strong>{entryName(exMap, p)}</strong>
            <span>{text}</span>
          </li>
        )
      })}
    </ul>
  )
}
