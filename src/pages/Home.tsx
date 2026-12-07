import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { backupDue, exportAll } from '../backup'
import { ask } from '../dialogs'
import { Icon } from '../components/Icon'
import { RoutinePreview } from '../components/RoutinePreview'
import { Sheet } from '../components/Sheet'
import { dayStart, weekStart } from '../profileStats'
import { cloneExercises, useExerciseMap, useStore } from '../store'
import type { Template } from '../types'
import { uid } from '../utils'

const MAX_EXERCISES = 3
const DAY_LETTERS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

/** «heute», «gestern», «vor 3 Tagen» nach Kalendertagen. */
function ago(from: number, now: number) {
  const days = Math.round((dayStart(now) - dayStart(from)) / 86_400_000)
  if (days <= 0) return 'heute'
  if (days === 1) return 'gestern'
  return `vor ${days} Tagen`
}

export function Home() {
  const templates = useStore((s) => s.templates)
  const workouts = useStore((s) => s.workouts)
  const active = useStore((s) => s.active)
  const startWorkout = useStore((s) => s.startWorkout)
  const saveTemplate = useStore((s) => s.saveTemplate)
  const deleteTemplate = useStore((s) => s.deleteTemplate)
  const exMap = useExerciseMap()
  const lastBackupAt = useStore((s) => s.lastBackupAt)
  const snooze = useStore((s) => s.snoozeBackupReminder)
  const [now] = useState(() => Date.now())
  const remindBackup = useStore((s) => backupDue(s, now))
  const nav = useNavigate()

  // Wochenübersicht (Montag bis Sonntag) und letzter Start pro Routine.
  const week = useMemo(() => {
    const monday = weekStart(now)
    const trained = new Set(workouts.filter((w) => w.startedAt >= monday).map((w) => dayStart(w.startedAt)))
    const days = DAY_LETTERS.map((letter, i) => {
      const d = new Date(monday)
      d.setDate(d.getDate() + i)
      return { letter, done: trained.has(d.getTime()), today: d.getTime() === dayStart(now), future: d.getTime() > now }
    })
    return { days, count: workouts.filter((w) => w.startedAt >= monday).length }
  }, [workouts, now])
  const lastDone = useMemo(() => {
    const m = new Map<string, number>()
    for (const w of workouts) if (w.templateId) m.set(w.templateId, Math.max(m.get(w.templateId) ?? 0, w.startedAt))
    return m
  }, [workouts])
  const [menuFor, setMenuFor] = useState<Template | null>(null)
  const [previewFor, setPreviewFor] = useState<Template | null>(null)

  const start = async (templateId: string | null) => {
    if (
      active &&
      !(await ask('Es läuft bereits ein Training. Verwerfen und neues starten?', {
        confirmLabel: 'Verwerfen und starten',
        danger: true,
      }))
    )
      return
    startWorkout(templateId)
    nav('/training')
  }

  const duplicate = (t: Template) =>
    saveTemplate({
      ...t,
      id: uid(),
      name: `${t.name} (Kopie)`,
      exercises: cloneExercises(t.exercises),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })

  return (
    <div className="page">
      <h1>Training</h1>

      <section className="week-card" aria-label="Wochenübersicht">
        <div className="week-dots">
          {week.days.map((d) => (
            <div key={d.letter} className={`week-day${d.today ? ' today' : ''}${d.future ? ' future' : ''}`}>
              <span className={`dot${d.done ? ' on' : ''}`} aria-label={d.done ? 'trainiert' : 'kein Training'} />
              <small>{d.letter}</small>
            </div>
          ))}
        </div>
        <p className="week-text">
          {week.count === 0
            ? 'Noch kein Training diese Woche'
            : `${week.count} ${week.count === 1 ? 'Training' : 'Trainings'} diese Woche`}
        </p>
      </section>

      {remindBackup && (
        <div className="backup-reminder">
          <Icon name="save" size={18} />
          <span className="backup-text">
            {lastBackupAt
              ? `Export vor ${Math.floor((now - lastBackupAt) / 86_400_000)} Tagen`
              : 'Noch nie gesichert'}
          </span>
          <button className="text-btn" onClick={exportAll}>
            Exportieren
          </button>
          <button className="text-btn muted" onClick={snooze}>
            Später
          </button>
        </div>
      )}

      <div className="section-head">
        <h2>Routinen</h2>
        <button className="text-btn" onClick={() => nav('/routine/neu')}>
          + Neue Routine
        </button>
      </div>

      {templates.length === 0 && (
        <div className="empty-card">
          <p>Noch keine Routinen.</p>
          <p className="muted">Erstelle eine Routine wie „Push“ oder „Beine“ mit deinen Übungen und Sets.</p>
          <button className="btn-primary" onClick={() => nav('/routine/neu')}>
            Erste Routine erstellen
          </button>
        </div>
      )}

      {templates.map((t) => {
        const last = lastDone.get(t.id)
        const shown = t.exercises.slice(0, MAX_EXERCISES)
        const more = t.exercises.length - shown.length
        return (
          <article key={t.id} className="card clickable routine-card" onClick={() => setPreviewFor(t)}>
            <div className="card-head">
              <h3>{t.name}</h3>
              <div className="card-actions">
                <button
                  className="icon-btn"
                  aria-label="Routinenoptionen"
                  onClick={(e) => {
                    e.stopPropagation()
                    setMenuFor(t)
                  }}
                >
                  •••
                </button>
                <button
                  className="play-btn"
                  aria-label={`${t.name} starten`}
                  onClick={(e) => {
                    e.stopPropagation()
                    start(t.id)
                  }}
                >
                  <Icon name="play" size={20} filled />
                </button>
              </div>
            </div>
            <p className="muted routine-last">{last ? `zuletzt: ${ago(last, now)}` : 'noch nie gemacht'}</p>
            {t.exercises.length === 0 ? (
              <p className="muted">Keine Übungen</p>
            ) : (
              <ul className="routine-list">
                {shown.map((e) => (
                  <li key={e.id}>
                    {e.sets.length} × {exMap.get(e.exerciseId)?.name ?? 'Unbekannte Übung'}
                  </li>
                ))}
                {more > 0 && <li className="muted">+{more} weitere</li>}
              </ul>
            )}
          </article>
        )
      })}

      <button className="text-btn wide start-empty" onClick={() => start(null)}>
        + Leeres Training starten
      </button>

      {previewFor && (
        <RoutinePreview
          template={previewFor}
          onClose={() => setPreviewFor(null)}
          onEdit={() => nav(`/routine/${previewFor.id}`)}
          onStart={() => {
            setPreviewFor(null)
            start(previewFor.id)
          }}
        />
      )}

      {menuFor && (
        <Sheet
          title={menuFor.name}
          onClose={() => setMenuFor(null)}
          actions={[
            { label: 'Bearbeiten', onClick: () => nav(`/routine/${menuFor.id}`) },
            { label: 'Duplizieren', onClick: () => duplicate(menuFor) },
            {
              label: 'Löschen',
              danger: true,
              onClick: async () => {
                if (await ask(`Routine „${menuFor.name}“ löschen?`, { confirmLabel: 'Löschen', danger: true }))
                  deleteTemplate(menuFor.id)
              },
            },
          ]}
        />
      )}
    </div>
  )
}
