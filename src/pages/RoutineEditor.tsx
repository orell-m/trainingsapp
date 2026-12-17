import { t } from '../i18n'
import { useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ask } from '../dialogs'
import { ExerciseList } from '../components/ExerciseList'
import { ExercisePicker } from '../components/ExercisePicker'
import { RoutineMeta } from '../components/RoutineMeta'
import { newExercise, usePrevious, useStore } from '../store'
import type { Template } from '../types'
import { useLeaveGuard } from '../useLeaveGuard'
import { uid } from '../utils'

export function RoutineEditor() {
  const { id } = useParams()
  const existing = useStore((s) => (id ? s.templates.find((t) => t.id === id) : undefined))
  const saveTemplate = useStore((s) => s.saveTemplate)
  const deleteTemplate = useStore((s) => s.deleteTemplate)
  const previous = usePrevious()
  const nav = useNavigate()
  const [params] = useSearchParams()

  const [initial] = useState<Template>(
    () =>
      existing ?? {
        id: uid(),
        name: '',
        folderId: params.get('ordner'),
        exercises: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
  )
  const [draft, setDraft] = useState(initial)
  const [picker, setPicker] = useState(false)
  /** Gesetzt beim Löschen: Die Routine fehlt dann im Store, die Seite soll aber nicht selbst umleiten. */
  const [leaving, setLeaving] = useState(false)

  const dirty = JSON.stringify(draft) !== JSON.stringify(initial)
  // Rückfrage bei ungespeicherten Änderungen, auch beim Schliessen und bei der Zurück-Taste.
  const allowLeave = useLeaveGuard(dirty)

  if (id && !existing) return leaving ? null : <Navigate to="/" replace />

  // Zurück zum Ordner der Routine, sonst zur Startseite.
  const home = draft.folderId ? `/ordner/${draft.folderId}` : '/'
  const close = () => nav(home)

  const save = () => {
    allowLeave()
    saveTemplate({
      ...draft,
      name: draft.name.trim() || t('Neue Routine'),
      note: draft.note?.trim() || undefined,
      location: draft.location?.trim() || undefined,
      updatedAt: Date.now(),
    })
    nav(home)
  }

  return (
    <div className="page full">
      <header className="topbar">
        <button className="icon-btn close" aria-label={t('Schliessen')} onClick={close}>
          ✕
        </button>
        <div className="topbar-title">{existing ? t('Routine bearbeiten') : t('Neue Routine')}</div>
        <button className="btn-primary" onClick={save}>
          {t('Speichern')}
        </button>
      </header>

      <input
        className="title-input"
        placeholder={t('Name der Routine')}
        value={draft.name}
        autoFocus={!existing}
        onChange={(e) => setDraft({ ...draft, name: e.target.value })}
      />

      <RoutineMeta
        location={draft.location ?? ''}
        note={draft.note ?? ''}
        onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
      />

      {draft.exercises.length === 0 && (
        <p className="empty">{t('Füge Übungen hinzu, um die Routine aufzubauen.')}</p>
      )}

      <ExerciseList
        mode="template"
        exercises={draft.exercises}
        onChange={(exercises) => setDraft((d) => ({ ...d, exercises }))}
        previous={previous}
      />

      <button className="btn-accent-soft wide" onClick={() => setPicker(true)}>
        {t('+ Übung hinzufügen')}
      </button>

      {existing && (
        <button
          className="btn-danger-soft wide"
          onClick={async () => {
            if (!(await ask(t('Routine „{name}“ löschen?', { name: existing.name }), { confirmLabel: t('Löschen'), danger: true }))) return
            allowLeave()
            setLeaving(true)
            deleteTemplate(existing.id)
            nav(home)
          }}
        >
          {t('Routine löschen')}
        </button>
      )}

      {picker && (
        <ExercisePicker
          onClose={() => setPicker(false)}
          onAdd={(ids) => {
            setDraft((d) => ({ ...d, exercises: [...d.exercises, ...ids.map(newExercise)] }))
            setPicker(false)
          }}
        />
      )}
    </div>
  )
}
