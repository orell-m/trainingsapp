import { t } from '../i18n'
import type { Pr } from '../prs'
import type { WeightUnit } from '../types'
import { useExerciseMap, useStore } from '../store'
import { entryName } from '../data/exercises'
import { fmtDelta, fmtSeconds } from '../utils'
import { fmtWeight, resolvePrefs, toUnit } from '../weights'

/** PRs mit Übungsnamen: 1RM-Rekorde als goldene Karten vorneweg, danach die übrigen als Liste. */
export function PrList({ prs, unit: workoutUnit }: { prs: Pr[]; unit?: WeightUnit }) {
  const exMap = useExerciseMap()
  const allPrefs = useStore((s) => s.exercisePrefs)
  const unitOf = (p: Pr) => workoutUnit ?? resolvePrefs(exMap.get(p.exerciseId), allPrefs[p.exerciseId]).unit
  const rms = prs.filter((p) => p.kind === 'e1rm')
  const others = prs.filter((p) => p.kind !== 'e1rm')
  return (
    <>
      {rms.map((p, i) => {
        const unit = unitOf(p)
        const set = `${fmtWeight(p.weight!, unit)} × ${p.reps}`
        const detail =
          p.previous != null
            ? t('aus {set} · bisher {previous} ({delta})', {
                set,
                previous: fmtWeight(p.previous, unit),
                delta: `${fmtDelta(toUnit(p.e1rm! - p.previous, unit))} ${unit}`,
              })
            : t('aus {set}', { set })
        return (
          <div key={`rm${i}`} className="pr-rm-card">
            <span className="pr-rm-label">🥇 {t('Neues 1RM')}</span>
            <span className="pr-rm-value">{fmtWeight(p.e1rm!, unit)}</span>
            <span className="pr-rm-name">{entryName(exMap, p)}</span>
            <span className="pr-rm-detail">{detail}</span>
          </div>
        )
      })}
      {others.length > 0 && (
        <ul className="pr-list">
          {others.map((p, i) => {
            const unit = unitOf(p)
            const w = (kg: number) => fmtWeight(kg, unit)
            let text = ''
            if (p.kind === 'repsAtWeight')
              text = t('Mehr Wdh. bei {weight}: {n} (bisher {previous})', {
                weight: w(p.weight!),
                n: p.reps!,
                previous: p.previous!,
              })
            else if (p.kind === 'reps')
              text = t('Neuer Wiederholungsrekord: {n} (bisher {previous})', {
                n: p.reps!,
                previous: p.previous!,
              })
            else
              text = t('Neue Bestzeit: {value} (bisher {previous})', {
                value: fmtSeconds(p.seconds!),
                previous: fmtSeconds(p.previous!),
              })
            return (
              <li key={i}>
                <strong>{entryName(exMap, p)}</strong>
                <span>{text}</span>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
