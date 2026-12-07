import { useEffect, useState } from 'react'
import {
  CATEGORY_LABELS,
  EQUIPMENT_LABELS,
  LEVEL_LABELS,
  MUSCLE_LABELS,
  imageUrl,
  loadInstructions,
} from '../data/exercises'
import { usePhoto } from '../photos'
import { useExerciseMap } from '../store'
import { CustomExerciseForm } from './CustomExerciseForm'
import { ExerciseStats, type StatsTab } from './ExerciseStats'

const TABS: { id: 'info' | StatsTab; label: string }[] = [
  { id: 'info', label: 'Ausführung' },
  { id: 'history', label: 'Verlauf' },
  { id: 'records', label: 'Rekorde' },
  { id: 'charts', label: 'Diagramme' },
]

interface Props {
  exerciseId: string
  onClose: () => void
}

/** Vollbildansicht einer Übung mit Bildern, Muskeln und Ausführung. */
export function ExerciseDetail({ exerciseId, onClose }: Props) {
  const ex = useExerciseMap().get(exerciseId)
  const photo = usePhoto(ex?.photoId)
  const [loaded, setLoaded] = useState<{ id: string; steps: string[] } | null>(null)
  const [frame, setFrame] = useState(0)
  const [paused, setPaused] = useState(false)
  const [editing, setEditing] = useState(false)
  const [tab, setTab] = useState<'info' | StatsTab>('info')

  const needsLoad = !!ex && !ex.custom && !ex.instructions
  useEffect(() => {
    if (!needsLoad) return
    let cancelled = false
    void loadInstructions().then((all) => {
      if (!cancelled) setLoaded({ id: exerciseId, steps: all[exerciseId] ?? [] })
    })
    return () => {
      cancelled = true
    }
  }, [exerciseId, needsLoad])

  const imageCount = ex?.images.length ?? 0
  useEffect(() => {
    if (imageCount < 2 || paused) return
    const id = setInterval(() => setFrame((f) => (f + 1) % imageCount), 1000)
    return () => clearInterval(id)
  }, [imageCount, paused])

  if (!ex) return null
  if (editing) return <CustomExerciseForm exercise={ex} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />

  const steps = ex.instructions ?? (loaded?.id === exerciseId ? loaded.steps : null)
  const muscles = ex.primary

  return (
    <div className="modal">
      <header className="topbar">
        <button className="text-btn" onClick={onClose}>
          Schliessen
        </button>
        <div className="topbar-title">Übung</div>
        {ex.custom ? (
          <button className="text-btn" onClick={() => setEditing(true)}>
            Bearbeiten
          </button>
        ) : (
          <span className="topbar-spacer" />
        )}
      </header>

      <div className="detail-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="detail-body">
        {tab !== 'info' ? (
          <>
            <h2 className="detail-name">{ex.name}</h2>
            <ExerciseStats exerciseId={exerciseId} tab={tab} />
          </>
        ) : (
          <>
        {imageCount > 0 && (
          <div
            className="detail-media"
            onClick={() => setPaused((p) => !p)}
            title={paused ? 'Antippen zum Abspielen' : 'Antippen zum Anhalten'}
          >
            {ex.images.map((img, i) => (
              <img key={img} src={imageUrl(img)} alt="" className={i === frame ? 'on' : ''} />
            ))}
            {paused && <span className="paused">❚❚</span>}
          </div>
        )}
        {photo && <img className="detail-photo" src={photo} alt="" />}

        <h2 className="detail-name">{ex.name}</h2>

        <div className="tag-row">
          {muscles.map((m) => (
            <span key={m} className="tag primary">
              {MUSCLE_LABELS[m] ?? m}
            </span>
          ))}
          {!muscles.length && <span className="tag primary">{ex.muscle}</span>}
          {ex.secondary.map((m) => (
            <span key={m} className="tag">
              {MUSCLE_LABELS[m] ?? m}
            </span>
          ))}
          {(ex.tertiary ?? []).map((m) => (
            <span key={m} className="tag light">
              {MUSCLE_LABELS[m] ?? m}
            </span>
          ))}
        </div>
        {(ex.secondary.length > 0 || !!ex.tertiary?.length) && (
          <p className="muted small tag-legend">Dunkel: Hauptmuskel · Blau: stark beteiligt · Grau: leicht beteiligt</p>
        )}
        <div className="tag-row">
          {ex.equipment && <span className="tag neutral">{EQUIPMENT_LABELS[ex.equipment] ?? ex.equipment}</span>}
          {ex.level && <span className="tag neutral">{LEVEL_LABELS[ex.level] ?? ex.level}</span>}
          {ex.category && <span className="tag neutral">{CATEGORY_LABELS[ex.category] ?? ex.category}</span>}
          {ex.custom && <span className="tag neutral">Eigene Übung</span>}
        </div>

        <h3 className="detail-section">Ausführung</h3>
        {ex.custom ? (
          ex.description?.trim() ? (
            <p className="description">{ex.description}</p>
          ) : (
            <p className="muted">Noch keine Beschreibung. Tippe auf „Bearbeiten“, um eine hinzuzufügen.</p>
          )
        ) : steps === null ? (
          <p className="muted">Lädt …</p>
        ) : steps.length ? (
          <ol className="steps">
            {steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        ) : (
          <p className="muted">Keine Anleitung vorhanden.</p>
        )}

        {!ex.custom && ex.images.length > 0 && (
          <p className="source">Bilder und Anleitung: free-exercise-db (Public Domain)</p>
        )}
          </>
        )}
      </div>
    </div>
  )
}
