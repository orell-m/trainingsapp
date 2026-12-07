import { useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { ask, notice } from '../dialogs'
import { exportAll, parseBackup } from '../backup'
import { PrList } from '../components/PrList'
import { computePrs } from '../prs'
import { useExerciseMap, useStore } from '../store'
import { fmtDuration, fmtNum, trainingLoad, volume } from '../utils'
import { toUnit } from '../weights'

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
  const exMap = useExerciseMap()
  const nav = useNavigate()
  const prs = useMemo(() => computePrs(workouts), [workouts])
  const fileInput = useRef<HTMLInputElement>(null)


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
        <button className="btn-secondary" onClick={exportAll}>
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
        const sets = w.exercises.reduce((n, e) => n + e.sets.length, 0)
        return (
          <article key={w.id} className="card clickable" onClick={() => nav(`/verlauf/${w.id}`)}>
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
            {prs.get(w.id) && (
              <div className="pr-box">
                <p className="pr-title">🏆 {prs.get(w.id)!.length} {prs.get(w.id)!.length === 1 ? 'Bestleistung' : 'Bestleistungen'}</p>
                <PrList prs={prs.get(w.id)!} unit={w.unit} />
              </div>
            )}
            <div className="stats compact">
              <div>
                <small>Dauer</small>
                {fmtDuration(((w.finishedAt ?? w.startedAt) - w.startedAt) / 1000)}
              </div>
              <div>
                <small>Volumen</small>
                {fmtNum(Math.round((toUnit(volume(w.exercises), w.unit ?? 'kg') ?? 0) * 10) / 10)} {w.unit ?? 'kg'}
              </div>
              <div>
                <small>Sets</small>
                {sets}
              </div>
            </div>

            <ul className="history-summary">
              {w.exercises.map((e) => (
                <li key={e.id}>
                  {e.sets.length} × {exMap.get(e.exerciseId)?.name}
                </li>
              ))}
            </ul>
            <p className="history-edit">Antippen zum Ansehen und Bearbeiten ›</p>
          </article>
        )
      })}
    </div>
  )
}
