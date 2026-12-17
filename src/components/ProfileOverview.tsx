import { useMemo, type ReactNode } from 'react'
import { plural, t } from '../i18n'
import { VOLUME_LANDMARKS, zoneOf } from '../data/volumeLandmarks'
import { setsOf, setsPerGroupByWeek } from '../profileStats'
import { progression, stagnation, wellbeing } from '../progress'
import { useExerciseMap, useStore } from '../store'
import { fmtDelta, fmtFixed1, fmtPercent } from '../utils'
import { axisDate, weekLabel } from '../weekLabels'
import { BarChart } from './BarChart'
import { GoalSection } from './GoalSection'
import { ProfileCard } from './ProfileCard'

export type ProfileArea = 'uebersicht' | 'fortschritt' | 'muskeln' | 'befinden'

interface Props {
  /** Wochen der Zeitraum-Wahl und Trainings je Woche. */
  weeks: number[]
  perWeek: number[]
  average: number
  /** Zeitraum des Profils in Wochen; gilt auch für die Vorschau-Kacheln. */
  weeksBack: number
  now: number
  onOpen: (area: ProfileArea) => void
}

/** Antippbare Vorschau auf einen Bereich. */
function GlanceTile({ title, value, tone, children, onClick }: {
  title: string
  value: string
  tone?: 'up' | 'down'
  children: ReactNode
  onClick: () => void
}) {
  return (
    <button className="glance-tile" onClick={onClick}>
      <small>{title}</small>
      <i className="glance-arrow" aria-hidden="true">
        ›
      </i>
      <strong className={tone}>{value}</strong>
      {children}
    </button>
  )
}

const toneOf = (v: number | null | undefined) => (v == null || v === 0 ? undefined : v > 0 ? 'up' : 'down')

/** Profil, Bereich «Übersicht»: Vorschau auf die anderen Bereiche, Ziel und Trainings pro Woche. */
export function ProfileOverview({ weeks, perWeek, average, weeksBack, now, onOpen }: Props) {
  const workouts = useStore((s) => s.workouts)
  const exMap = useExerciseMap()
  const days = weeksBack * 7

  const stalls = useMemo(() => stagnation(workouts, exMap, now).length, [workouts, exMap, now])
  const change = useMemo(() => progression(workouts, exMap, days, now).average, [workouts, exMap, days, now])
  const mood = useMemo(() => wellbeing(workouts, [], days, now), [workouts, days, now])
  const energy = mood.recent.energy
  const energyBefore = mood.before.energy

  // Wie im Bereich Muskeln bei «Ø Zeitraum»: abgeschlossene Wochen des Zeitraums, ohne die laufende.
  const muscles = useMemo(() => {
    const range = weeks.slice(0, -1)
    const byWeek = setsPerGroupByWeek(workouts, exMap, range)
    const n = range.length || 1
    const avgOf = (g: string) => range.reduce((a, w) => a + setsOf(byWeek.get(w), g), 0) / n
    const groups = Object.entries(VOLUME_LANDMARKS)
    const any = groups.some(([g]) => avgOf(g) > 0)
    const building = groups.filter(([g, r]) => ['grow', 'focus'].includes(zoneOf(avgOf(g), r))).length
    return { any, building, total: groups.length }
  }, [workouts, exMap, weeks])

  return (
    <>
      <ProfileCard title={t('Auf einen Blick')}>
        <div className="glance-grid">
          <GlanceTile title={t('Fortschritt')} value={change == null ? '–' : fmtPercent(change)} tone={toneOf(change)} onClick={() => onOpen('fortschritt')}>
            {change == null ? <span>{t('Kein Vergleichswert')}</span> : <span>{t('Ø Progression')}</span>}
            {stalls > 0 && <span className="glance-warn">{t('{n} im Stillstand', { n: stalls })}</span>}
          </GlanceTile>
          <GlanceTile
            title={t('Muskeln')}
            value={muscles.any ? t('{n} von {total}', { n: muscles.building, total: muscles.total }) : '–'}
            onClick={() => onOpen('muskeln')}
          >
            <span>{muscles.any ? t('Gruppen im Aufbau oder Fokus') : t('Keine Sätze im Zeitraum')}</span>
          </GlanceTile>
          <GlanceTile title={t('Befinden')} value={energy == null ? '–' : fmtFixed1(energy)} onClick={() => onOpen('befinden')}>
            {energy == null ? (
              <span>{t('Keine Rückmeldungen im Zeitraum')}</span>
            ) : (
              <>
                <span>{t('Energie Ø von 5')}</span>
                {energyBefore != null && <span>{t('{delta} zum Zeitraum davor', { delta: fmtDelta(energy - energyBefore) })}</span>}
              </>
            )}
          </GlanceTile>
        </div>
      </ProfileCard>

      <GoalSection />

      <ProfileCard title={t('Trainings pro Woche')}>
        <BarChart
          title={t('Trainings pro Woche')}
          hideTitle
          bars={weeks.map((w, i) => ({
            label: weekLabel(w),
            axis: axisDate.format(w),
            value: perWeek[i],
            current: i === weeks.length - 1,
          }))}
          format={(v) => plural(v, t('{n} Training'), t('{n} Trainings'))}
          average={average}
        />
      </ProfileCard>
    </>
  )
}
