import { useMemo, useState } from 'react'
import { LOCALE, plural, t } from '../i18n'
import { entryName } from '../data/exercises'
import { progression, refKey, stagnation, type ExerciseRef, type ValueKind } from '../progress'
import { useExerciseMap, useStore } from '../store'
import { fmtNum, fmtPercent } from '../utils'
import { fmtWeight, resolvePrefs } from '../weights'
import { ExerciseDetail } from './ExerciseDetail'
import { Icon } from './Icon'
import { Segmented } from './Segmented'

const PERIODS = [
  { value: 30, label: t('1 Monat') },
  { value: 91, label: t('3 Monate') },
  { value: 182, label: t('6 Monate') },
]

const sinceDate = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' })

/** Profil, Bereich «Fortschritt»: Progression und Stillstand je Übung und Griff. */
export function ProfileProgress({ now }: { now: number }) {
  const workouts = useStore((s) => s.workouts)
  const exercisePrefs = useStore((s) => s.exercisePrefs)
  const exMap = useExerciseMap()

  const [days, setDays] = useState(30)
  const [info, setInfo] = useState(false)
  const [detail, setDetail] = useState<ExerciseRef | null>(null)

  const { items, average, skipped } = useMemo(() => progression(workouts, exMap, days, now), [workouts, exMap, days, now])
  const stalls = useMemo(() => stagnation(workouts, exMap, now), [workouts, exMap, now])

  const fmtValue = (e: ExerciseRef, kind: ValueKind, value: number) =>
    kind === 'reps'
      ? t('{n} Wdh.', { n: fmtNum(value) })
      : fmtWeight(value, resolvePrefs(exMap.get(e.exerciseId), exercisePrefs[e.exerciseId]).unit)

  return (
    <>
      <div className="section-title">
        <h3>{t('Progression')}</h3>
        <button className="info-toggle" aria-label={t('Berechnung erklären')} aria-expanded={info} onClick={() => setInfo((v) => !v)}>
          <Icon name="info" size={20} />
        </button>
      </div>
      {info && (
        <p className="info-text">
          {t(
            'Pro Training zählt bei Übungen mit Gewicht das beste geschätzte 1RM, sonst die meisten Wiederholungen in einem Satz. Jeder Griff zählt als eigene Übung. Progression: der beste Wert der letzten 2 Trainings im Vergleich zum besten Wert der letzten 2 Trainings vor dem Zeitraum, für die Übungen der letzten 10 Trainings. Stillstand: in den letzten 4 Trainings mehr als 0.5 % über dem früheren Bestwert kam nicht vor (ab 5 Trainings, davon mindestens 3 in den letzten 2 Monaten).',
          )}
        </p>
      )}

      <Segmented label={t('Zeitraum')} options={PERIODS} value={days} onChange={setDays} />

      <div className="record progress-total">
        <small>{t('Ø Progression')}</small>
        <strong>{average == null ? '–' : fmtPercent(average)}</strong>
        <span>{plural(items.length, t('aus {n} Übung'), t('aus {n} Übungen'))}</span>
        {skipped > 0 && <span>{t('{n} ohne Vergleichswert', { n: skipped })}</span>}
      </div>

      {items.length > 0 && (
        <ul className="progress-list card">
          {items.map((i) => (
            <li key={refKey(i)}>
              <button onClick={() => setDetail(i)}>
                <span>{entryName(exMap, i)}</span>
                <strong className={i.change > 0 ? 'up' : i.change < 0 ? 'down' : ''}>{fmtPercent(i.change)}</strong>
                <small>
                  {fmtValue(i, i.kind, i.from)} → {fmtValue(i, i.kind, i.to)}
                </small>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="section-title">
        <h3>{t('Stillstand')}</h3>
      </div>
      {stalls.length ? (
        <ul className="progress-list card">
          {stalls.map((s) => (
            <li key={refKey(s)}>
              <button onClick={() => setDetail(s)}>
                <span>{entryName(exMap, s)}</span>
                <strong>{fmtValue(s, s.kind, s.best)}</strong>
                <small>{t('seit {date} kein neuer Bestwert', { date: sinceDate.format(s.since) })}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">{t('Kein Stillstand. Bei allen Übungen gab es in den letzten 4 Trainings einen neuen Bestwert.')}</p>
      )}

      {detail && <ExerciseDetail exerciseId={detail.exerciseId} grip={detail.grip} onClose={() => setDetail(null)} />}
    </>
  )
}
