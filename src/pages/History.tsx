import { useState } from 'react'
import { useExerciseMap, useStore } from '../store'
import { fmtDuration, fmtNum, fmtSet, volume } from '../utils'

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

  return (
    <div className="page">
      <h1>Verlauf</h1>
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
                  onClick={(ev) => {
                    ev.stopPropagation()
                    if (confirm('Training aus dem Verlauf löschen?')) deleteWorkout(w.id)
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
