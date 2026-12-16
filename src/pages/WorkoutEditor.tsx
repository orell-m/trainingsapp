import { t, plural } from '../i18n'
import { useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { ask } from '../dialogs'
import { ExerciseList } from '../components/ExerciseList'
import { ExercisePicker } from '../components/ExercisePicker'
import { PrList } from '../components/PrList'
import { ReviewDialog } from '../components/ReviewDialog'
import { RoutineMeta } from '../components/RoutineMeta'
import { UnitSelect } from '../components/UnitSelect'
import { computePrs } from '../prs'
import { fmtWeight } from '../weights'
import { newExercise, useStore } from '../store'
import type { Workout, WorkoutReview } from '../types'
import { useLeaveGuard } from '../useLeaveGuard'
import { doneOnly, durationMinutes, stars, trainingLoad, volume } from '../utils'

const noPrevious = () => null

/** Lokale Zeit im Format von <input type="datetime-local">. */
const toLocalInput = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16)

/** Ein abgeschlossenes Training nachträglich bearbeiten. */
export function WorkoutEditor() {
  const { id } = useParams()
  const original = useStore((s) => s.workouts.find((w) => w.id === id))
  const updateWorkout = useStore((s) => s.updateWorkout)
  const defaultUnit = useStore((s) => s.settings.unit)
  const deleteWorkout = useStore((s) => s.deleteWorkout)
  const nav = useNavigate()
  const allWorkouts = useStore((s) => s.workouts)
  const prs = useMemo(() => computePrs(allWorkouts), [allWorkouts])
  const [draft, setDraft] = useState<Workout | undefined>(original)
  const [picker, setPicker] = useState(false)
  const [reviewing, setReviewing] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const dirty = JSON.stringify(draft) !== JSON.stringify(original)
  // Rückfrage bei ungespeicherten Änderungen, auch bei Abbrechen und der Zurück-Taste.
  const allowLeave = useLeaveGuard(dirty && !leaving)

  if (!original || !draft) return leaving ? null : <Navigate to="/verlauf" replace />

  const patch = (p: Partial<Workout>) => setDraft((d) => (d ? { ...d, ...p } : d))
  const minutes = Math.round(durationMinutes(draft) ?? 0)
  const allSets = draft.exercises.flatMap((e) => e.sets)
  const kept = allSets.filter((s) => s.done)
  const r = draft.review
  const hasReview = !!r && (r.rating != null || r.rpe != null || r.energy != null || r.note)

  const myPrs = prs.get(draft.id)
  const back = () => nav('/verlauf')

  const save = async () => {
    const open = allSets.length - kept.length
    if (
      open > 0 &&
      !(await ask(t('{n} Set(s) sind nicht abgehakt und werden nicht gespeichert. Trotzdem speichern?', { n: open }), {
        confirmLabel: t('Speichern'),
      }))
    )
      return
    if (kept.length === 0 && !(await ask(t('Kein Set übrig. Training trotzdem speichern?'), { confirmLabel: t('Speichern') })))
      return
    allowLeave()
    setLeaving(true)
    updateWorkout(draft)
    nav('/verlauf')
  }

  const remove = async () => {
    if (!(await ask(t('Training aus dem Verlauf löschen?'), { confirmLabel: t('Löschen'), danger: true }))) return
    allowLeave()
    setLeaving(true)
    deleteWorkout(draft.id)
    nav('/verlauf')
  }

  return (
    <div className="page full">
      <header className="topbar">
        <button className="text-btn" onClick={back}>
          {t('Abbrechen')}
        </button>
        <div className="topbar-title">{t('Training bearbeiten')}</div>
        <button className="btn-primary" disabled={!dirty} onClick={save}>
          {t('Speichern')}
        </button>
      </header>

      <input className="title-input" value={draft.name} onChange={(e) => patch({ name: e.target.value })} />

      <RoutineMeta
        location={draft.location ?? ''}
        note={draft.note ?? ''}
        onChange={(p) => patch(p)}
      />

      <div className="routine-meta">
        <label>
          <span className="label">{t('Beginn')}</span>
          <input
            type="datetime-local"
            value={toLocalInput(draft.startedAt)}
            onChange={(e) => {
              const t = new Date(e.target.value).getTime()
              if (Number.isNaN(t)) return
              // Dauer bleibt gleich, wenn der Beginn verschoben wird.
              patch({ startedAt: t, finishedAt: t + minutes * 60000 })
            }}
          />
        </label>
        <label>
          <span className="label">{t('Dauer (Minuten)')}</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={minutes}
            onChange={(e) => patch({ finishedAt: draft.startedAt + Math.max(0, Number(e.target.value) || 0) * 60000 })}
          />
        </label>
      </div>

      <UnitSelect value={draft.unit} onChange={(unit) => patch({ unit })} />

      <div className="stats">
        <div>
          <small>{t('Volumen')}</small>
          {fmtWeight(volume(doneOnly(draft.exercises)), draft.unit ?? defaultUnit)}
        </div>
        <div>
          <small>Sets</small>
          {kept.length}
        </div>
        <div>
          <small>{t('Last')}</small>
          {trainingLoad(draft) ?? '—'}
        </div>
      </div>

      {myPrs && myPrs.length > 0 && (
        <div className="pr-box">
          <p className="pr-title">
            🏆 {plural(myPrs.length, t('{n} Bestleistung'), t('{n} Bestleistungen'))}
          </p>
          <PrList prs={myPrs} unit={draft.unit} />
        </div>
      )}

      <button className="btn-accent-soft wide" onClick={() => setReviewing(true)}>
        {hasReview
          ? t('Bewertung: {summary} – bearbeiten', {
              summary:
                [r?.rating != null && stars(r.rating), r?.rpe != null && `RPE ${r.rpe}`, r?.energy != null && `${t('Energie')} ${r.energy}/5`]
                  .filter(Boolean)
                  .join(' · ') || t('Notiz'),
            })
          : t('Bewertung hinzufügen')}
      </button>

      <ExerciseList
        mode="workout"
        unit={draft.unit}
        exercises={draft.exercises}
        onChange={(exercises) => patch({ exercises })}
        previous={noPrevious}
      />

      <p className="muted small">{t('Nicht abgehakte Sets werden beim Speichern entfernt.')}</p>

      <button className="btn-accent-soft wide" onClick={() => setPicker(true)}>
        {t('+ Übung hinzufügen')}
      </button>
      <button className="btn-danger-soft wide" onClick={remove}>
        {t('Training löschen')}
      </button>

      {reviewing && (
        <ReviewDialog
          initial={draft.review}
          skipLabel={t('Entfernen')}
          onBack={() => setReviewing(false)}
          onDone={(review: WorkoutReview | null) => {
            patch({ review: review ?? undefined })
            setReviewing(false)
          }}
        />
      )}

      {picker && (
        <ExercisePicker
          onClose={() => setPicker(false)}
          onAdd={(ids) => {
            patch({ exercises: [...draft.exercises, ...ids.map(newExercise)] })
            setPicker(false)
          }}
        />
      )}
    </div>
  )
}
