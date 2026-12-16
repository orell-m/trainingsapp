import { useMemo } from 'react'
import { plural, t } from '../i18n'
import { progression, stagnation, wellbeing } from '../progress'
import { useExerciseMap, useStore } from '../store'
import { fmtFixed1, fmtPercent } from '../utils'
import { axisDate, weekLabel } from '../weekLabels'
import { BarChart } from './BarChart'
import { GoalSection } from './GoalSection'
import { RangePicker } from './RangePicker'

export type ProfileArea = 'uebersicht' | 'fortschritt' | 'muskeln' | 'befinden'

interface Props {
  /** Wochen der Zeitraum-Wahl und Trainings je Woche. */
  weeks: number[]
  perWeek: number[]
  average: number
  weeksBack: number
  onWeeksBack: (weeks: number) => void
  now: number
  onOpen: (area: ProfileArea) => void
}

/** Profil, Bereich «Übersicht»: Hinweise auf die anderen Bereiche, Ziel und Trainings pro Woche. */
export function ProfileOverview({ weeks, perWeek, average, weeksBack, onWeeksBack, now, onOpen }: Props) {
  const workouts = useStore((s) => s.workouts)
  const exMap = useExerciseMap()

  const stalls = useMemo(() => stagnation(workouts, exMap, now).length, [workouts, exMap, now])
  const change = useMemo(() => progression(workouts, exMap, 30, now).average, [workouts, exMap, now])
  const energy = useMemo(() => wellbeing(workouts, [], now).recent.energy, [workouts, now])

  const hints: { area: ProfileArea; text: string }[] = []
  if (stalls > 0) hints.push({ area: 'fortschritt', text: plural(stalls, t('{n} Übung im Stillstand'), t('{n} Übungen im Stillstand')) })
  if (change != null) hints.push({ area: 'fortschritt', text: t('Ø Progression im letzten Monat: {value}', { value: fmtPercent(change) }) })
  if (energy != null) hints.push({ area: 'befinden', text: t('Energie zuletzt Ø {value} von 5', { value: fmtFixed1(energy) }) })

  return (
    <>
      {hints.map((h) => (
        <button key={h.text} className="hint-card" onClick={() => onOpen(h.area)}>
          <span>{h.text}</span>
          <span aria-hidden="true">›</span>
        </button>
      ))}

      <GoalSection />

      <RangePicker value={weeksBack} onChange={onWeeksBack} />

      <BarChart
        title={t('Trainings pro Woche')}
        bars={weeks.map((w, i) => ({
          label: weekLabel(w),
          axis: axisDate.format(w),
          value: perWeek[i],
          current: i === weeks.length - 1,
        }))}
        format={(v) => plural(v, t('{n} Training'), t('{n} Trainings'))}
        average={average}
      />
    </>
  )
}
