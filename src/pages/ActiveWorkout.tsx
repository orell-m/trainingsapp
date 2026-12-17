import { t } from '../i18n'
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
import { Elapsed } from '../components/Elapsed'
import { doneOnly, volume } from '../utils'
import { fmtWeight } from '../weights'

export function ActiveWorkout() {
  const active = useStore((s) => s.active)
  const rest = useStore((s) => s.rest)
  const defaultUnit = useStore((s) => s.settings.unit)
  const templates = useStore((s) => s.templates)
  const updateActive = useStore((s) => s.updateActive)
  const finishWorkout = useStore((s) => s.finishWorkout)
  const discardWorkout = useStore((s) => s.discardWorkout)
  const startRest = useStore((s) => s.startRest)
  const stopRest = useStore((s) => s.stopRest)
  const previous = usePrevious()
  const nav = useNavigate()
  const [picker, setPicker] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [details, setDetails] = useState(false)
  /** Neue PRs des gerade beendeten Trainings; offen, bis der Dialog geschlossen wird. */
  const [newPrs, setNewPrs] = useState<{ prs: Pr[]; unit?: WeightUnit } | null>(null)
  /** Gesetzt, sobald die Review-Abfrage offen ist; enthält die Wahl zum Routine-Update. */
  const [reviewFor, setReviewFor] = useState<{ update: boolean } | null>(null)

  // Beim Beenden sorgt die Seite selbst für das Ziel (Verlauf); nur sonst zurück zur Startseite.
  if (!active) {
    if (newPrs) {
      const rmCount = newPrs.prs.filter((p) => p.kind === 'e1rm').length
      return (
        <div className="overlay center">
          <div className="preview review">
            <div className="preview-head">
              <span />
              <h3>
                {rmCount === 0
                  ? `🏆 ${t('Neue Bestleistungen')}`
                  : rmCount === 1
                    ? `🥇 ${t('Neues 1RM!')}`
                    : `🥇 ${t('{n} neue 1RM!', { n: rmCount })}`}
              </h3>
              <span />
            </div>
            <div className="preview-list">
              <PrList prs={newPrs.prs} unit={newPrs.unit} />
            </div>
            <button className="btn-primary wide" onClick={() => nav('/verlauf')}>
              {t('Weiter')}
            </button>
          </div>
        </div>
      )
    }
    return leaving ? null : <Navigate to="/" replace />
  }

  const allSets = active.exercises.flatMap((e) => e.sets)
  const doneSets = allSets.filter((s) => s.done)
  const doneVolume = volume(doneOnly(active.exercises))

  const discard = async () => {
    if (!(await ask(t('Training verwerfen? Alle Eingaben gehen verloren.'), { confirmLabel: t('Verwerfen'), danger: true })))
      return
    discardWorkout()
    nav('/')
  }

  const finish = async () => {
    if (doneSets.length === 0) {
      if (await ask(t('Noch kein Set abgehakt. Training verwerfen?'), { confirmLabel: t('Verwerfen'), danger: true })) {
        discardWorkout()
        nav('/')
      }
      return
    }
    const open = allSets.length - doneSets.length
    if (
      open > 0 &&
      !(await ask(t('{n} Set(s) sind nicht abgehakt und werden nicht gespeichert. Training beenden?', { n: open }), {
        confirmLabel: t('Beenden'),
      }))
    )
      return
    const tpl = templates.find((t) => t.id === active.templateId)
    const update =
      !!tpl &&
      templateDiffers(tpl, active) &&
      (await ask(t('Routine „{name}“ mit den Werten dieses Trainings aktualisieren?', { name: tpl.name }), {
        confirmLabel: t('Aktualisieren'),
        cancelLabel: t('Nicht ändern'),
        preferCancel: true,
      }))
    setReviewFor({ update })
  }

  const saveWorkout = (review: WorkoutReview | null) => {
    setLeaving(true)
    // PRs mit den abgehakten Sets dieses Trainings gegen den bisherigen Verlauf prüfen.
    const done = { ...active, exercises: doneOnly(active.exercises) }
    const prs = computePrs([...useStore.getState().workouts, done]).get(active.id) ?? []
    finishWorkout(reviewFor?.update ?? false, review)
    if (prs.length) setNewPrs({ prs, unit: active.unit })
    else nav('/verlauf')
  }

  return (
    <div className={`page full${rest ? ' with-rest-bar' : ''}`}>
      <header className="topbar">
        <button className="icon-btn close" aria-label={t('Minimieren')} onClick={() => nav('/')}>
          ⌄
        </button>
        <div className="topbar-title" aria-label={t('Laufende Dauer')}>
          <Elapsed since={active.startedAt} />
        </div>
        <button className="btn-primary" onClick={finish}>
          {t('Beenden')}
        </button>
        <div
          className="progress"
          role="progressbar"
          aria-label={t('Abgehakte Sets')}
          aria-valuemin={0}
          aria-valuemax={allSets.length}
          aria-valuenow={doneSets.length}
        >
          <span style={{ width: `${allSets.length ? (doneSets.length / allSets.length) * 100 : 0}%` }} />
        </div>
      </header>

      <input
        className="title-input"
        value={active.name}
        onChange={(e) => updateActive((w) => ({ ...w, name: e.target.value }))}
      />

      <div className="summary-line">
        <Elapsed since={active.startedAt} /> · {fmtWeight(doneVolume, active.unit ?? defaultUnit)} · {doneSets.length}/{allSets.length} Sets
      </div>

      <button className="details-toggle" aria-expanded={details} onClick={() => setDetails((v) => !v)}>
        <span>{t('Details')}</span>
        <span className="muted">
          {active.location?.trim() || t('Kein Ort')} · {active.unit ?? t('Standard')}
          {active.note?.trim() ? ` · ${t('Notiz')}` : ''}
        </span>
        <span className={`chev${details ? ' open' : ''}`} aria-hidden="true">
          ›
        </span>
      </button>
      {details && (
        <>
          <RoutineMeta
            location={active.location ?? ''}
            note={active.note ?? ''}
            onChange={(patch) => updateActive((w) => ({ ...w, ...patch }))}
          />
          <UnitSelect value={active.unit} onChange={(unit) => updateActive((w) => ({ ...w, unit }))} />
        </>
      )}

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
        {t('+ Übung hinzufügen')}
      </button>
      <button className="btn-danger-soft wide" onClick={discard}>
        {t('Training verwerfen')}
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
