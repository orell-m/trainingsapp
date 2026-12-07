import { useRef, useState } from 'react'
import { ask, notice } from '../dialogs'
import { buildBackup, downloadBackup, parseBackup } from '../backup'
import { useExerciseMap, useStore } from '../store'
import { fmtDuration, fmtNum, fmtSet, trainingLoad, volume } from '../utils'

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n)

const dateFmt = new Intl.DateTimeFormat('de-CH', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

export function History() {
  const workouts = useStore((s) => s.workouts)
  const deleteWorkout = useStore((s) => s.deleteWorkout)
  const exMap = useExerciseMap()
  const prefs = useStore((s) => s.exercisePrefs)
  const [open, setOpen] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const exportData = () => downloadBackup(buildBackup(useStore.getState()))

  const importFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const data = parseBackup(await file.text())
      const n = data.workouts.length
      const ok = await ask(
        `${n} Training(s) und ${data.templates.length} Routine(n) gefunden. Zu deinen Daten hinzufügen? Vorhandene bleiben unverändert.`,
        { confirmLabel: 'Hinzufügen' },
      )
      if (!ok) return
      const added = useStore.getState().importData(data)
      await notice(`${added.workouts} Training(s) und ${added.templates} Routine(n) hinzugefügt.`)
    } catch (e) {
      await notice(e instanceof Error ? e.message : 'Import fehlgeschlagen.')
    }
  }

  return (
    <div className="page">
      <h1>Verlauf</h1>
      <div className="row-gap">
        <button className="btn-secondary" onClick={exportData}>
          Exportieren
        </button>
        <button className="btn-secondary" onClick={() => fileInput.current?.click()}>
          Importieren
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            void importFile(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>
      {workouts.length === 0 && <p className="empty">Noch keine abgeschlossenen Trainings.</p>}

      {workouts.map((w) => {
        const expanded = open === w.id
        const sets = w.exercises.reduce((n, e) => n + e.sets.length, 0)
        return (
          <article key={w.id} className="card" onClick={() => setOpen(expanded ? null : w.id)}>
            <h3>{w.name}</h3>
            <p className="muted">
              {dateFmt.format(w.startedAt)}
              {w.location ? ` · ${w.location}` : ''}
            </p>
            {w.review && (w.review.rating != null || w.review.rpe != null) && (
              <p className="review-line">
                {w.review.rating != null && <span className="review-stars">{stars(w.review.rating)}</span>}
                {w.review.rpe != null && <span>RPE {w.review.rpe}</span>}
                {trainingLoad(w) != null && <span>Last {trainingLoad(w)}</span>}
              </p>
            )}
            {w.note && <p className="history-note">{w.note}</p>}
            <div className="stats compact">
              <div>
                <small>Dauer</small>
                {fmtDuration(((w.finishedAt ?? w.startedAt) - w.startedAt) / 1000)}
              </div>
              <div>
                <small>Volumen</small>
                {fmtNum(volume(w.exercises))} kg
              </div>
              <div>
                <small>Sets</small>
                {sets}
              </div>
            </div>

            {expanded ? (
              <div className="history-detail">
                {w.review && (
                  <div className="review-detail">
                    {w.review.energy != null && <p>Energie zu Beginn: {w.review.energy} von 5</p>}
                    {w.review.note && <p className="history-note">{w.review.note}</p>}
                  </div>
                )}
                {w.exercises.map((e) => (
                  <div key={e.id}>
                    <h4>{exMap.get(e.exerciseId)?.name}</h4>
                    {e.note?.trim() && <p className="history-note">{e.note}</p>}
                    <ol>
                      {e.sets.map((s) => (
                        <li key={s.id}>{fmtSet(s, prefs[e.exerciseId]?.unit)}</li>
                      ))}
                    </ol>
                  </div>
                ))}
                <button
                  className="btn-danger-soft wide"
                  onClick={async (ev) => {
                    ev.stopPropagation()
                    if (await ask('Training aus dem Verlauf löschen?', { confirmLabel: 'Löschen', danger: true }))
                      deleteWorkout(w.id)
                  }}
                >
                  Training löschen
                </button>
              </div>
            ) : (
              <ul className="history-summary">
                {w.exercises.map((e) => (
                  <li key={e.id}>
                    {e.sets.length} × {exMap.get(e.exerciseId)?.name}
                  </li>
                ))}
              </ul>
            )}
          </article>
        )
      })}
    </div>
  )
}
