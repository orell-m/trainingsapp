import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { backupDue, exportAll } from '../backup'
import { ask } from '../dialogs'
import { RoutinePreview } from '../components/RoutinePreview'
import { Sheet } from '../components/Sheet'
import { cloneExercises, useExerciseMap, useStore } from '../store'
import type { Template } from '../types'
import { uid } from '../utils'

export function Home() {
  const templates = useStore((s) => s.templates)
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

      {remindBackup && (
        <div className="backup-reminder">
          <p>
            <strong>Daten sichern</strong>
            {lastBackupAt
              ? ` Letzter Export vor ${Math.floor((now - lastBackupAt) / 86_400_000)} Tagen.`
              : ' Noch nie exportiert.'}{' '}
            Deine Trainings liegen nur in diesem Browser.
          </p>
          <div className="row-gap">
            <button className="btn-primary" onClick={exportAll}>
              Jetzt exportieren
            </button>
            <button className="text-btn" onClick={snooze}>
              Später
            </button>
          </div>
        </div>
      )}

      <button className="btn-secondary wide" onClick={() => start(null)}>
        + Leeres Training starten
      </button>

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

      {templates.map((t) => (
        <article key={t.id} className="card clickable" onClick={() => setPreviewFor(t)}>
          <div className="card-head">
            <h3>{t.name}</h3>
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
          </div>
          <p className="muted clamp">
            {t.exercises.length
              ? t.exercises.map((e) => exMap.get(e.exerciseId)?.name).join(', ')
              : 'Keine Übungen'}
          </p>
          <button
            className="btn-primary wide"
            onClick={(e) => {
              e.stopPropagation()
              start(t.id)
            }}
          >
            Routine starten
          </button>
        </article>
      ))}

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
