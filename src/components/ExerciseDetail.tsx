import { t } from '../i18n'
import { useEffect, useState } from 'react'
import {
  CATEGORY_LABELS,
  EQUIPMENT_LABELS,
  LEVEL_LABELS,
  muscleLabel,
  imageUrl,
  loadInstructions,
} from '../data/exercises'
import { usePhoto } from '../photos'
import { useExerciseMap } from '../store'
import { CustomExerciseForm } from './CustomExerciseForm'
import { MuscleFigure } from './MuscleFigure'
import { ExerciseStats, type StatsTab } from './ExerciseStats'

const TABS: { id: 'info' | StatsTab; label: string }[] = [
  { id: 'info', label: t('Ausführung') },
  { id: 'history', label: t('Verlauf') },
  { id: 'records', label: t('Rekorde') },
  { id: 'charts', label: t('Diagramme') },
]

interface Props {
  exerciseId: string
  /** Griff des Eintrags, von dem aus die Übung geöffnet wurde (Vorauswahl der Statistik). */
  grip?: string
  onClose: () => void
}

/** Vollbildansicht einer Übung mit Bildern, Muskeln und Ausführung. */
export function ExerciseDetail({ exerciseId, grip, onClose }: Props) {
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
  const drawingSource = ex.images[0]?.startsWith('wg-')
    ? { name: 'Workout Guide (Bryl Lim, Everkinetic)', url: 'https://github.com/bryllim/workout-guide' }
    : { name: 'Everkinetic', url: 'https://github.com/everkinetic/data' }
  // Legende nur für die Stufen, die vorkommen; die Zahlen sind das Gewicht in der Satzzählung.
  const legend = [
    t('Dunkelblau: Hauptmuskel'),
    ex.secondary.length > 0 && t('Hellblau: stark beteiligt (½)'),
    !!ex.minor?.length && t('Grau: leicht beteiligt (¼)'),
    !!ex.tertiary?.length && t('Umrandet: kaum beteiligt (zählt nicht)'),
  ].filter(Boolean)

  return (
    <div className="modal">
      <header className="topbar">
        <button className="text-btn" onClick={onClose}>
          {t('Schliessen')}
        </button>
        <div className="topbar-title">{t('Übung')}</div>
        {ex.custom ? (
          <button className="text-btn" onClick={() => setEditing(true)}>
            {t('Bearbeiten')}
          </button>
        ) : (
          <span className="topbar-spacer" />
        )}
      </header>

      <div className="detail-tabs" role="tablist">
        {TABS.map((x) => (
          <button key={x.id} role="tab" aria-selected={tab === x.id} className={tab === x.id ? 'on' : ''} onClick={() => setTab(x.id)}>
            {x.label}
          </button>
        ))}
      </div>

      <div className="detail-body">
        {tab !== 'info' ? (
          <>
            <h2 className="detail-name">{ex.name}</h2>
            <ExerciseStats exerciseId={exerciseId} tab={tab} grip={grip} />
          </>
        ) : (
          <>
        {imageCount > 0 && (
          <div
            className="detail-media"
            onClick={() => setPaused((p) => !p)}
            title={imageCount < 2 ? undefined : paused ? t('Antippen zum Abspielen') : t('Antippen zum Anhalten')}
          >
            {ex.images.map((img, i) => (
              <img key={img} src={imageUrl(img)} alt="" className={i === frame ? 'drawing on' : 'drawing'} />
            ))}
            {paused && imageCount > 1 && <span className="paused">❚❚</span>}
          </div>
        )}
        {imageCount === 0 && !ex.custom && <MuscleFigure exercise={ex} />}
        {photo && <img className="detail-photo" src={photo} alt="" />}

        <h2 className="detail-name">{ex.name}</h2>

        <div className="tag-row">
          {muscles.map((m) => (
            <span key={m} className="tag primary">
              {muscleLabel(m, ex)}
            </span>
          ))}
          {!muscles.length && <span className="tag primary">{t(ex.muscle)}</span>}
          {ex.secondary.map((m) => (
            <span key={m} className="tag">
              {muscleLabel(m, ex)}
            </span>
          ))}
          {(ex.minor ?? []).map((m) => (
            <span key={m} className="tag light">
              {muscleLabel(m, ex)}
            </span>
          ))}
          {(ex.tertiary ?? []).map((m) => (
            <span key={m} className="tag faint">
              {muscleLabel(m, ex)}
            </span>
          ))}
        </div>
        {legend.length > 1 && <p className="muted small tag-legend">{legend.join(' · ')}</p>}
        <div className="tag-row">
          {ex.equipment && <span className="tag neutral">{EQUIPMENT_LABELS[ex.equipment] ?? ex.equipment}</span>}
          {ex.level && <span className="tag neutral">{LEVEL_LABELS[ex.level] ?? ex.level}</span>}
          {ex.category && <span className="tag neutral">{CATEGORY_LABELS[ex.category] ?? ex.category}</span>}
          {ex.custom && <span className="tag neutral">{t('Eigene Übung')}</span>}
        </div>

        <h3 className="detail-section">{t('Ausführung')}</h3>
        {ex.custom ? (
          ex.description?.trim() ? (
            <p className="description">{ex.description}</p>
          ) : (
            <p className="muted">{t('Noch keine Beschreibung. Tippe auf „Bearbeiten“, um eine hinzuzufügen.')}</p>
          )
        ) : steps === null ? (
          <p className="muted">{t('Lädt …')}</p>
        ) : steps.length ? (
          <ol className="steps">
            {steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        ) : (
          <p className="muted">{t('Keine Anleitung vorhanden.')}</p>
        )}

        {!ex.custom && (
          <p className="source">
            {imageCount > 0 ? (
              <>
                {t('Zeichnung (bearbeitet):')}{' '}
                <a href={drawingSource.url} target="_blank" rel="noreferrer">
                  {drawingSource.name}
                </a>
                ,{' '}
                <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">
                  CC BY-SA 4.0
                </a>
              </>
            ) : (
              t('Muskelgrafik: react-native-body-highlighter (MIT)')
            )}
            {!ex.instructions && (
              <>
                <br />
                {t('Anleitung: free-exercise-db (Public Domain)')}
              </>
            )}
          </p>
        )}
          </>
        )}
      </div>
    </div>
  )
}
