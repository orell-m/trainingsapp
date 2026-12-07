import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ask } from '../dialogs'
import { ExerciseList } from '../components/ExerciseList'
import { ExercisePicker } from '../components/ExercisePicker'
import { PrList } from '../components/PrList'
import { ReviewDialog } from '../components/ReviewDialog'
import { RoutineMeta } from '../components/RoutineMeta'
import { UnitSelect } from '../components/UnitSelect'
import { RestTimerBar } from '../components/Rest'
import { computePrs, type Pr } from '../prs'
import type { WeightUnit, WorkoutReview } from '../types'
import { newExercise, templateDiffers, usePrevious, useStore } from '../store'
import { fmtDuration, fmtNum, useNow, volume } from '../utils'

export function ActiveWorkout() {
  const active = useStore((s) => s.active)
  const rest = useStore((s) => s.rest)
  const templates = useStore((s) => s.templates)
  const updateActive = useStore((s) => s.updateActive)
  const finishWorkout = useStore((s) => s.finishWorkout)
  const discardWorkout = useStore((s) => s.discardWorkout)
  const startRest = useStore((s) => s.startRest)
  const stopRest = useStore((s) => s.stopRest)
  const previous = usePrevious()
  const nav = useNavigate()
  const now = useNow(1000)
  const [picker, setPicker] = useState(false)
  const [leaving, setLeaving] = useState(false)
  /** Gesetzt, sobald die Review-Abfrage offen ist; enthält die Wahl zum Routine-Update. */
  /** Neue PRs des gerade beendeten Trainings; offen, bis der Dialog geschlossen wird. */
  const [newPrs, setNewPrs] = useState<Pr[] | null>(null)
  const [newPrsUnit, setNewPrsUnit] = useState<WeightUnit | undefined>()
  const [reviewFor, setReviewFor] = useState<{ update: boolean } | null>(null)

  // Beim Beenden sorgt die Seite selbst für das Ziel (Verlauf); nur sonst zurück zur Startseite.
  if (!active) {
    if (newPrs?.length) {
      return (
        <div className="overlay center">
          <div className="preview review">
            <div className="preview-head">
              <span />
              <h3>🏆 Neue Bestleistungen</h3>
              <span />
            </div>
            <div className="preview-list">
              <PrList prs={newPrs} unit={newPrsUnit} />
            </div>
            <button className="btn-primary wide" onClick={() => nav('/verlauf')}>
              Weiter
            </button>
          </div>
        </div>
      )
    }
    return leaving ? null : <Navigate to="/" replace />
  }

  const allSets = active.exercises.flatMap((e) => e.sets)
  const doneSets = allSets.filter((s) => s.done)
  const doneVolume = volume(active.exercises.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })))

  const discard = async () => {
    if (!(await ask('Training verwerfen? Alle Eingaben gehen verloren.', { confirmLabel: 'Verwerfen', danger: true })))
      return
    discardWorkout()
    nav('/')
  }

  const finish = async () => {
    if (doneSets.length === 0) {
      if (await ask('Noch kein Set abgehakt. Training verwerfen?', { confirmLabel: 'Verwerfen', danger: true })) {
        discardWorkout()
        nav('/')
      }
      return
    }
    const open = allSets.length - doneSets.length
    if (
      open > 0 &&
      !(await ask(`${open} Set(s) sind nicht abgehakt und werden nicht gespeichert. Training beenden?`, {
        confirmLabel: 'Beenden',
      }))
    )
      return
    const tpl = templates.find((t) => t.id === active.templateId)
    const update =
      !!tpl &&
      templateDiffers(tpl, active) &&
      (await ask(`Routine „${tpl.name}“ mit den Werten dieses Trainings aktualisieren?`, {
        confirmLabel: 'Aktualisieren',
        cancelLabel: 'Nicht ändern',
      }))
    setReviewFor({ update })
  }

  const saveWorkout = (review: WorkoutReview | null) => {
    setLeaving(true)
    // PRs mit den abgehakten Sets dieses Trainings gegen den bisherigen Verlauf prüfen.
    const done = {
      ...active,
      exercises: active.exercises.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })),
    }
    const prs = computePrs([...useStore.getState().workouts, done]).get(active.id) ?? []
    finishWorkout(reviewFor?.update ?? false, review)
    if (prs.length) {
      setNewPrsUnit(active.unit)
      setNewPrs(prs)
    }
    else nav('/verlauf')
  }

  return (
    <div className={`page full${rest ? ' with-rest-bar' : ''}`}>
      <header className="topbar">
        <button className="icon-btn close" aria-label="Minimieren" onClick={() => nav('/')}>
          ⌄
        </button>
        <div className="topbar-title">Training läuft</div>
        <button className="btn-primary" onClick={finish}>
          Beenden
        </button>
      </header>

      <input
        className="title-input"
        value={active.name}
        onChange={(e) => updateActive((w) => ({ ...w, name: e.target.value }))}
      />

      <RoutineMeta
        location={active.location ?? ''}
        note={active.note ?? ''}
        onChange={(patch) => updateActive((w) => ({ ...w, ...patch }))}
      />

      <UnitSelect value={active.unit} onChange={(unit) => updateActive((w) => ({ ...w, unit }))} />

      <div className="stats">
        <div>
          <small>Dauer</small>
          {fmtDuration((now - active.startedAt) / 1000)}
        </div>
        <div>
          <small>Volumen</small>
          {fmtNum(doneVolume)} kg
        </div>
        <div>
          <small>Sets</small>
          {doneSets.length}/{allSets.length}
        </div>
      </div>

      <ExerciseList
        mode="workout"
        unit={active.unit}
        exercises={active.exercises}
        onChange={(exercises) => updateActive((w) => ({ ...w, exercises }))}
        previous={previous}
        rest={rest}
        onSetDone={(set, restSeconds, done) => {
          if (done && restSeconds > 0) startRest(set.id, restSeconds)
          else if (!done && rest?.setId === set.id) stopRest()
        }}
      />

      <button className="btn-accent-soft wide" onClick={() => setPicker(true)}>
        + Übung hinzufügen
      </button>
      <button className="btn-danger-soft wide" onClick={discard}>
        Training verwerfen
      </button>

      <RestTimerBar />

      {reviewFor && <ReviewDialog onDone={saveWorkout} onBack={() => setReviewFor(null)} />}

      {picker && (
        <ExercisePicker
          onClose={() => setPicker(false)}
          onAdd={(ids) => {
            updateActive((w) => ({ ...w, exercises: [...w.exercises, ...ids.map(newExercise)] }))
            setPicker(false)
          }}
        />
      )}
    </div>
  )
}
