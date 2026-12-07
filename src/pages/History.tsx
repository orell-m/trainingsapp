import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ask, notice } from '../dialogs'
import { exportAll, parseBackup } from '../backup'
import { Sheet, type SheetAction } from '../components/Sheet'
import { computePrs } from '../prs'
import { useExerciseMap, useStore } from '../store'
import type { Workout } from '../types'
import { fmtDuration, fmtNum, volume } from '../utils'
import { toUnit } from '../weights'

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n)

const dateFmt = new Intl.DateTimeFormat('de-CH', { weekday: 'short', day: 'numeric', month: 'short' })
const monthFmt = new Intl.DateTimeFormat('de-CH', { month: 'long', year: 'numeric' })
const MAX_EXERCISES = 3

export function History() {
  const workouts = useStore((s) => s.workouts)
  const exMap = useExerciseMap()
  const nav = useNavigate()
  const prs = useMemo(() => computePrs(workouts), [workouts])
  const fileInput = useRef<HTMLInputElement>(null)
  const [menu, setMenu] = useState(false)

  // Neueste zuerst, gruppiert nach Kalendermonat.
  const months = useMemo(() => {
    const groups: { key: string; title: string; items: Workout[] }[] = []
    for (const w of [...workouts].sort((a, b) => b.startedAt - a.startedAt)) {
      const d = new Date(w.startedAt)
      const key = `${d.getFullYear()}-${d.getMonth()}`
      const last = groups.at(-1)
      if (last?.key === key) last.items.push(w)
      else groups.push({ key, title: monthFmt.format(d), items: [w] })
    }
    return groups
  }, [workouts])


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

  const menuActions: SheetAction[] = [
    { label: 'Exportieren', onClick: exportAll },
    { label: 'Importieren', onClick: () => fileInput.current?.click() },
  ]

  return (
    <div className="page">
      <div className="page-head">
        <h1>Verlauf</h1>
        <button className="icon-btn" aria-label="Mehr" onClick={() => setMenu(true)}>
          •••
        </button>
      </div>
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
      {menu && <Sheet actions={menuActions} onClose={() => setMenu(false)} />}
      {workouts.length === 0 && <p className="empty">Noch keine abgeschlossenen Trainings.</p>}

      {months.map((m) => (
        <section key={m.key}>
          <h2 className="month-title">
            {m.title} · {m.items.length} {m.items.length === 1 ? 'Training' : 'Trainings'}
          </h2>
          {m.items.map((w) => {
            const sets = w.exercises.reduce((n, e) => n + e.sets.length, 0)
            const unit = w.unit ?? 'kg'
            const wPrs = prs.get(w.id)
            const r = w.review
            const shown = w.exercises.slice(0, MAX_EXERCISES)
            const more = w.exercises.length - shown.length
            return (
              <article key={w.id} className="card clickable history-card" onClick={() => nav(`/verlauf/${w.id}`)}>
                <div className="history-top">
                  <h3>{w.name}</h3>
                  {r && (r.rating != null || r.rpe != null) && (
                    <span className="review-line">
                      {r.rating != null && <span className="review-stars">{stars(r.rating)}</span>}
                      {r.rpe != null && <span>RPE {r.rpe}</span>}
                    </span>
                  )}
                  <span className="chev" aria-hidden="true">
                    ›
                  </span>
                </div>
                <p className="muted history-meta">
                  {dateFmt.format(w.startedAt).replace('.,', ',')}
                  {w.location ? ` · ${w.location}` : ''}
                </p>
                <p className="history-figures">
                  {fmtDuration(((w.finishedAt ?? w.startedAt) - w.startedAt) / 1000)} ·{' '}
                  {fmtNum(Math.round((toUnit(volume(w.exercises), unit) ?? 0) * 10) / 10)} {unit} · {sets} Sets
                  {wPrs && (
                    <span className="pr-badge-small" title="Bestleistungen">
                      🏆 {wPrs.length}
                    </span>
                  )}
                </p>
                {w.note && <p className="history-note">{w.note}</p>}
                <ul className="history-summary">
                  {shown.map((e) => (
                    <li key={e.id}>
                      {e.sets.length} × {exMap.get(e.exerciseId)?.name}
                    </li>
                  ))}
                  {more > 0 && <li className="muted">+{more} weitere</li>}
                </ul>
              </article>
            )
          })}
        </section>
      ))}
    </div>
  )
}
