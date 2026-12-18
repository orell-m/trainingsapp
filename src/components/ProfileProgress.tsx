import { useMemo, useState } from 'react'
import { LOCALE, plural, t } from '../i18n'
import { entryName } from '../data/exercises'
import { progression, refKey, stagnation, type ExerciseRef, type ValueKind } from '../progress'
import { useExerciseMap, useStore } from '../store'
import { fmtNum, fmtPercent } from '../utils'
import { fmtWeight, resolvePrefs } from '../weights'
import { ExerciseDetail } from './ExerciseDetail'
import { Icon } from './Icon'
import { ProfileCard } from './ProfileCard'

/** So viele Übungen zeigt die Liste, bis man «Alle» antippt. */
const PREVIEW = 5

const sinceDate = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' })

/** Profil, Bereich «Fortschritt»: Progression und Stillstand je Übung und Griff. */
export function ProfileProgress({ weeksBack, now }: { weeksBack: number; now: number }) {
  const workouts = useStore((s) => s.workouts)
  const exercisePrefs = useStore((s) => s.exercisePrefs)
  const exMap = useExerciseMap()

  const [detail, setDetail] = useState<ExerciseRef | null>(null)
  const [showAll, setShowAll] = useState(false)

  const { items, average, skipped } = useMemo(() => progression(workouts, exMap, weeksBack * 7, now), [workouts, exMap, weeksBack, now])
  const stalls = useMemo(() => stagnation(workouts, exMap, now), [workouts, exMap, now])

  const shown = showAll ? items : items.slice(0, PREVIEW)
  // Balkenlänge relativ zum grössten Betrag der Liste; die halbe Breite entspricht 100 %.
  const maxAbs = Math.max(...items.map((i) => Math.abs(i.change)), 0)
  const barWidth = (change: number) => (maxAbs > 0 ? `${(Math.abs(change) / maxAbs) * 50}%` : '0%')
  const toneOf = (v: number) => (v > 0 ? 'up' : v < 0 ? 'down' : '')

  const fmtValue = (e: ExerciseRef, kind: ValueKind, value: number) =>
    kind === 'reps'
      ? t('{n} Wdh.', { n: fmtNum(value) })
      : fmtWeight(value, resolvePrefs(exMap.get(e.exerciseId), exercisePrefs[e.exerciseId]).unit)

  return (
    <>
      <ProfileCard
        title={t('Progression')}
        info={t(
          'Pro Training zählt bei Übungen mit Gewicht das beste geschätzte 1RM, sonst die meisten Wiederholungen in einem Satz. Jeder Griff zählt als eigene Übung. Progression: der beste Wert der letzten 2 Trainings im Vergleich zum besten Wert der letzten 2 Trainings vor dem Zeitraum, für die Übungen der letzten 10 Trainings. Stillstand: in den letzten 5 Trainings mehr als 0.5 % über dem früheren Bestwert kam nicht vor (ab 6 Trainings, davon mindestens 3 in den letzten 2 Monaten, und die Übung wurde im letzten Monat gemacht).',
        )}
        action={
          items.length > PREVIEW
            ? { label: showAll ? t('Weniger') : t('Alle ({n})', { n: items.length }), onClick: () => setShowAll((v) => !v) }
            : undefined
        }
      >
        <div className="progress-total">
          <strong className={average == null ? '' : toneOf(average)}>{average == null ? '–' : fmtPercent(average)}</strong>
          <span>
            {plural(items.length, t('aus {n} Übung'), t('aus {n} Übungen'))}
            {skipped > 0 && ` · ${t('{n} ohne Vergleichswert', { n: skipped })}`}
          </span>
        </div>

        {items.length > 0 && (
          <ul className="progress-list">
            {shown.map((i) => (
              <li key={refKey(i)}>
                <button onClick={() => setDetail(i)}>
                  <span className="progress-name">{entryName(exMap, i)}</span>
                  <strong className={toneOf(i.change)}>{fmtPercent(i.change)}</strong>
                  <span className="prog-bar" aria-hidden="true">
                    <i className={toneOf(i.change)} style={{ width: barWidth(i.change) }} />
                  </span>
                  <small>
                    {fmtValue(i, i.kind, i.from)} → {fmtValue(i, i.kind, i.to)}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        )}
      </ProfileCard>

      <ProfileCard title={t('Stillstand')} badge={stalls.length > 0 && <span className="count-pill">{stalls.length}</span>}>
        {stalls.length ? (
          <ul className="progress-list stall-list">
            {stalls.map((s) => (
              <li key={refKey(s)}>
                <button onClick={() => setDetail(s)}>
                  <i className="stall-dot" aria-hidden="true" />
                  <span className="progress-name">{entryName(exMap, s)}</span>
                  <strong>{fmtValue(s, s.kind, s.best)}</strong>
                  <small>{t('seit {date} kein neuer Bestwert', { date: sinceDate.format(s.since) })}</small>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="stall-none">
            <Icon name="check" size={20} />
            <span>{t('Kein Stillstand. Bei allen Übungen gab es in den letzten 5 Trainings einen neuen Bestwert.')}</span>
          </p>
        )}
      </ProfileCard>

      {detail && <ExerciseDetail exerciseId={detail.exerciseId} grip={detail.grip} onClose={() => setDetail(null)} />}
    </>
  )
}
