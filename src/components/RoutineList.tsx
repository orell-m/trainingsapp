import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ask } from '../dialogs'
import { dayStart } from '../profileStats'
import { exerciseName } from '../data/exercises'
import { cloneExercises, useExerciseMap, useStore } from '../store'
import type { Template } from '../types'
import { DAY_MS, uid } from '../utils'
import { useStartWorkout } from '../useStartWorkout'
import { Icon } from './Icon'
import { RoutinePreview } from './RoutinePreview'
import { Sheet } from './Sheet'

const MAX_EXERCISES = 3

/** «heute», «gestern», «vor 3 Tagen» nach Kalendertagen. */
function ago(from: number, now: number) {
  const days = Math.round((dayStart(now) - dayStart(from)) / DAY_MS)
  if (days <= 0) return 'heute'
  if (days === 1) return 'gestern'
  return `vor ${days} Tagen`
}

/** Routinen als Karten mit Start-Knopf, Vorschau und Menü (Bearbeiten, Duplizieren, Verschieben, Löschen). */
export function RoutineList({ templates }: { templates: Template[] }) {
  const workouts = useStore((s) => s.workouts)
  const folders = useStore((s) => s.folders)
  const saveTemplate = useStore((s) => s.saveTemplate)
  const deleteTemplate = useStore((s) => s.deleteTemplate)
  const moveTemplate = useStore((s) => s.moveTemplate)
  const exMap = useExerciseMap()
  const start = useStartWorkout()
  const nav = useNavigate()
  const [now] = useState(() => Date.now())
  const [menuFor, setMenuFor] = useState<Template | null>(null)
  const [moveFor, setMoveFor] = useState<Template | null>(null)
  const [previewFor, setPreviewFor] = useState<Template | null>(null)

  const lastDone = useMemo(() => {
    const m = new Map<string, number>()
    for (const w of workouts) if (w.templateId) m.set(w.templateId, Math.max(m.get(w.templateId) ?? 0, w.startedAt))
    return m
  }, [workouts])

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
    <>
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
                    {e.sets.length} × {exerciseName(exMap, e.exerciseId)}
                  </li>
                ))}
                {more > 0 && <li className="muted">+{more} weitere</li>}
              </ul>
            )}
          </article>
        )
      })}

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
            { label: 'In Ordner verschieben …', onClick: () => setMoveFor(menuFor) },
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

      {moveFor && (
        <Sheet
          title={`„${moveFor.name}“ verschieben nach`}
          onClose={() => setMoveFor(null)}
          actions={[
            ...folders.map((f) => ({
              label: f.name,
              selected: moveFor.folderId === f.id,
              onClick: () => moveTemplate(moveFor.id, f.id),
            })),
            { label: 'Ohne Ordner', selected: !moveFor.folderId, onClick: () => moveTemplate(moveFor.id, null) },
          ]}
        />
      )}
    </>
  )
}
