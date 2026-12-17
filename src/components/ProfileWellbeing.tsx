import { useMemo, useState } from 'react'
import { plural, t } from '../i18n'
import { wellbeing, type WellbeingField } from '../progress'
import { useStore } from '../store'
import { fmtDelta, fmtFixed1, round1 } from '../utils'
import { BarChart } from './BarChart'
import { Chips } from './Chips'
import { LineChart } from './LineChart'
import { ProfileCard } from './ProfileCard'

/** `better`: höher ist besser; bei der Anstrengung ist höher nicht automatisch besser. */
const FIELDS: { field: WellbeingField; label: string; short: string; max: number; better: boolean }[] = [
  { field: 'rpe', label: t('Anstrengung (RPE)'), short: t('Anstrengung'), max: 10, better: false },
  { field: 'rating', label: t('Bewertung'), short: t('Bewertung'), max: 5, better: true },
  { field: 'energy', label: t('Energie'), short: t('Energie'), max: 5, better: true },
]

interface Props {
  /** Wochen der Zeitraum-Wahl. */
  weeks: number[]
  /** Zeitraum des Profils in Wochen; die Kennzahlen vergleichen ihn mit dem gleich langen Zeitraum davor. */
  weeksBack: number
  now: number
}

/** Profil, Bereich «Befinden»: Rückmeldungen am Ende der Trainings. */
export function ProfileWellbeing({ weeks, weeksBack, now }: Props) {
  const workouts = useStore((s) => s.workouts)
  const data = useMemo(() => wellbeing(workouts, weeks, weeksBack * 7, now), [workouts, weeks, weeksBack, now])
  const [shown, setShown] = useState<WellbeingField>('energy')

  if (!data.any) {
    return <p className="muted">{t('Noch keine Rückmeldungen. Die Werte stammen aus der Rückmeldung am Ende eines Trainings.')}</p>
  }

  const chart = FIELDS.find((f) => f.field === shown)!

  return (
    <>
      <ProfileCard
        title={t('Im Zeitraum')}
        info={t(
          'Ø der Rückmeldungen im gewählten Zeitraum. Die Pille zeigt die Veränderung zum gleich langen Zeitraum davor: grün besser, rot schlechter. Bei der Anstrengung ist höher nicht automatisch besser, deshalb bleibt sie grau.',
        )}
      >
        <div className="profile-stats flat">
          {FIELDS.map(({ field, short, max, better }) => {
            const recent = data.recent[field]
            const before = data.before[field]
            // Auf eine Nachkommastelle gerundet, wie angezeigt; sonst wäre «+0.0» grün.
            const delta = recent == null || before == null ? null : round1(recent - before)
            const tone = delta == null || delta === 0 || !better ? 'neutral' : delta > 0 ? 'up' : 'down'
            return (
              <div key={field}>
                <small>{short}</small>
                <strong>{recent == null ? '–' : fmtFixed1(recent)}</strong>
                <span>{t('von {max}', { max })}</span>
                {delta != null && <em className={`delta-pill ${tone}`}>{fmtDelta(delta)}</em>}
              </div>
            )
          })}
        </div>
      </ProfileCard>

      <ProfileCard title={t('Verlauf')}>
        <Chips label={t('Wert')} options={FIELDS.map((f) => ({ value: f.field, label: f.short }))} value={shown} onChange={setShown} />
        <LineChart
          key={shown}
          weekly
          title={chart.label}
          points={data.weeks.flatMap((w) => {
            const v = w[shown]
            return v == null ? [] : [{ t: w.week, v }]
          })}
          format={(v) => t('{value} von {max}', { value: fmtFixed1(v), max: chart.max })}
        />
      </ProfileCard>

      <ProfileCard title={t('Bewertung nach Energie')}>
        {data.enough ? (
          <BarChart
            title={t('Bewertung nach Energie')}
            hideTitle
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
      </ProfileCard>
    </>
  )
}
