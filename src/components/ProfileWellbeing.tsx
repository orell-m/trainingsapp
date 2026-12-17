import { useMemo } from 'react'
import { plural, t } from '../i18n'
import { wellbeing, type WellbeingField } from '../progress'
import { useStore } from '../store'
import { fmtDelta, fmtFixed1 } from '../utils'
import { BarChart } from './BarChart'
import { LineChart } from './LineChart'

const FIELDS: { field: WellbeingField; label: string; max: number }[] = [
  { field: 'rpe', label: t('Anstrengung (RPE)'), max: 10 },
  { field: 'rating', label: t('Bewertung'), max: 5 },
  { field: 'energy', label: t('Energie'), max: 5 },
]

interface Props {
  /** Wochen der Zeitraum-Wahl. */
  weeks: number[]
  /** Zeitraum des Profils in Wochen; die Kacheln vergleichen ihn mit dem gleich langen Zeitraum davor. */
  weeksBack: number
  now: number
}

/** Profil, Bereich «Befinden»: Rückmeldungen am Ende der Trainings. */
export function ProfileWellbeing({ weeks, weeksBack, now }: Props) {
  const workouts = useStore((s) => s.workouts)
  const data = useMemo(() => wellbeing(workouts, weeks, weeksBack * 7, now), [workouts, weeks, weeksBack, now])

  if (!data.any) {
    return <p className="muted">{t('Noch keine Rückmeldungen. Die Werte stammen aus der Rückmeldung am Ende eines Trainings.')}</p>
  }

  return (
    <>
      <div className="record-grid wellbeing-tiles">
        {FIELDS.map(({ field, label, max }) => {
          const recent = data.recent[field]
          const before = data.before[field]
          return (
            <div key={field} className="record">
              <small>{label}</small>
              <strong>{recent == null ? '–' : fmtFixed1(recent)}</strong>
              <span>{t('von {max}', { max })}</span>
              <span>
                {recent == null || before == null
                  ? '–'
                  : t('{delta} gegenüber dem Zeitraum davor', { delta: fmtDelta(recent - before) })}
              </span>
            </div>
          )
        })}
      </div>
      <p className="muted small">{t('Ø im Zeitraum, verglichen mit dem Zeitraum davor.')}</p>

      {FIELDS.map(({ field, label, max }) => (
        <LineChart
          key={field}
          weekly
          title={label}
          points={data.weeks.flatMap((w) => {
            const v = w[field]
            return v == null ? [] : [{ t: w.week, v }]
          })}
          format={(v) => t('{value} von {max}', { value: fmtFixed1(v), max })}
        />
      ))}

      {data.enough ? (
        <BarChart
          title={t('Bewertung nach Energie')}
          bars={data.ratingByEnergy.map((r) => ({
            label: `${t('Energie')} ${r.energy} · ${plural(r.count, t('{n} Training'), t('{n} Trainings'))}`,
            axis: String(r.energy),
            value: r.rating ?? 0,
          }))}
          format={(v) => (v > 0 ? t('{value} von {max}', { value: fmtFixed1(v), max: 5 }) : '–')}
          valueLabel={fmtFixed1}
        />
      ) : (
        <p className="muted">
          {t('Ab 10 Trainings mit Energie und Bewertung siehst du hier, wie deine Tagesform mit der Bewertung zusammenhängt.')}
        </p>
      )}
    </>
  )
}
