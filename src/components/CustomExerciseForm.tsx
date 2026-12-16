import { t } from '../i18n'
import { useRef, useState } from 'react'
import { EQUIPMENT_LABELS, MUSCLES } from '../data/exercises'
import { ask } from '../dialogs'
import { deletePhoto, savePhoto, usePhoto } from '../photos'
import { isExerciseUsed, useStore } from '../store'
import type { Exercise } from '../types'

interface Props {
  /** Bestehende eigene Übung bearbeiten; ohne: neue anlegen. */
  exercise?: Exercise
  initialName?: string
  onClose: () => void
  onSaved: (exercise: Exercise) => void
}

/** Formular für eigene Übungen: Name, Muskelgruppe, Equipment, Beschreibung, Foto. */
export function CustomExerciseForm({ exercise, initialName = '', onClose, onSaved }: Props) {
  const add = useStore((s) => s.addCustomExercise)
  const update = useStore((s) => s.updateCustomExercise)
  const remove = useStore((s) => s.deleteCustomExercise)
  const used = useStore((s) => (exercise ? isExerciseUsed(s, exercise.id) : false))

  const [name, setName] = useState(exercise?.name ?? initialName)
  const [muscle, setMuscle] = useState<string>(exercise?.muscle ?? MUSCLES[0])
  const [equipment, setEquipment] = useState(exercise?.equipment ?? '')
  const [description, setDescription] = useState(exercise?.description ?? '')
  const [tracking, setTracking] = useState<'' | 'time'>(exercise?.tracking ?? '')
  const [photoId, setPhotoId] = useState(exercise?.photoId ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const photo = usePhoto(photoId)

  const originalPhoto = exercise?.photoId ?? null
  /** Fotos, die in diesem Formular neu gespeichert wurden (zum Aufräumen beim Abbrechen). */
  const newPhotos = useRef<string[]>([])

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const id = await savePhoto(file)
      newPhotos.current.push(id)
      setPhotoId(id)
    } catch {
      setError(t('Das Bild konnte nicht gelesen werden.'))
    } finally {
      setBusy(false)
    }
  }

  const cleanup = (keep: string | null) => {
    for (const id of [...newPhotos.current, originalPhoto]) if (id && id !== keep) void deletePhoto(id)
  }

  const cancel = () => {
    for (const id of newPhotos.current) void deletePhoto(id)
    onClose()
  }

  const save = () => {
    const data = {
      name: name.trim(),
      muscle,
      equipment: equipment || null,
      description: description.trim(),
      photoId,
      tracking: tracking || undefined,
    }
    if (!data.name) return
    cleanup(photoId)
    if (exercise) {
      update(exercise.id, data)
      onSaved({ ...exercise, ...data })
    } else {
      onSaved(add(data))
    }
  }

  const del = async () => {
    if (!exercise || !(await ask(t('Übung „{name}“ löschen?', { name: exercise.name }), { confirmLabel: t('Löschen'), danger: true }))) return
    cleanup(null)
    remove(exercise.id)
    onClose()
  }

  return (
    <div className="modal">
      <header className="topbar">
        <button className="text-btn" onClick={cancel}>
          {t('Abbrechen')}
        </button>
        <div className="topbar-title">{exercise ? t('Übung bearbeiten') : t('Eigene Übung')}</div>
        <button className="btn-primary" disabled={!name.trim() || busy} onClick={save}>
          {t('Speichern')}
        </button>
      </header>

      <div className="form-body">
        <label>
          {t('Name')}
          <input autoFocus={!exercise} placeholder={t('z. B. Cable Crossover')} value={name} onChange={(e) => setName(e.target.value)} />
        </label>

        <div className="form-row">
          <label>
            {t('Muskelgruppe')}
            <select value={muscle} onChange={(e) => setMuscle(e.target.value)}>
              {MUSCLES.map((m) => (
                <option key={m} value={m}>
                  {t(m)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('Equipment')}
            <select value={equipment} onChange={(e) => setEquipment(e.target.value)}>
              <option value="">{t('Keine Angabe')}</option>
              {Object.entries(EQUIPMENT_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label>
          {t('Erfassung')}
          <select value={tracking} onChange={(e) => setTracking(e.target.value as '' | 'time')}>
            <option value="">{t('Gewicht und Wiederholungen')}</option>
            <option value="time">{t('Nur Zeit (z. B. Plank)')}</option>
          </select>
        </label>

        <label>
          {t('Ausführung')}
          <textarea
            rows={6}
            placeholder={t('Wie wird die Übung ausgeführt? Worauf achten?')}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>

        <div className="photo-field">
          <span className="label">{t('Foto')}</span>
          {photo && <img src={photo} alt="" />}
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              void pickPhoto(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <div className="row-gap">
            <button className="btn-secondary" disabled={busy} onClick={() => fileInput.current?.click()}>
              {busy ? t('Wird verarbeitet …') : photoId ? t('Foto ändern') : t('Foto aufnehmen / auswählen')}
            </button>
            {photoId && (
              <button className="btn-danger-soft" onClick={() => setPhotoId(null)}>
                {t('Entfernen')}
              </button>
            )}
          </div>
          {error && <p className="error">{error}</p>}
        </div>

        {exercise && (
          <>
            <button className="btn-danger-soft wide" disabled={used} onClick={del}>
              {t('Übung löschen')}
            </button>
            {used && (
              <p className="muted small">{t('Diese Übung wird in einer Routine oder im Verlauf verwendet und kann nicht gelöscht werden.')}</p>
            )}
          </>
        )}
      </div>
    </div>
  )
}
