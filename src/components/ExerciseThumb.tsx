import { useState } from 'react'
import { thumbUrl } from '../data/exercises'
import { usePhoto } from '../photos'
import type { Exercise } from '../types'
import { MuscleThumb } from './MuscleFigure'

/** Stabiler Farbton (0–359) aus dem Namen: dieselbe Übung hat immer dieselbe Farbe. */
function hueOf(name: string) {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360
  return h
}

/** Rundes Vorschaubild: eigenes Foto, sonst Zeichnung, sonst Muskelgrafik; bei eigenen Übungen Anfangsbuchstabe. */
export function ExerciseThumb({ exercise }: { exercise: Exercise | undefined }) {
  const photo = usePhoto(exercise?.photoId)
  const src = photo ?? (exercise && thumbUrl(exercise.id))
  // Lädt ein Bild nicht (offline, fehlende Datei), erscheint der Ersatz statt eines leeren Kreises.
  const [failed, setFailed] = useState<string | null>(null)
  if (src && failed !== src) {
    return (
      <img
        className={photo ? 'thumb' : 'thumb drawing'}
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setFailed(src)}
      />
    )
  }
  if (exercise && !exercise.custom) return <MuscleThumb exercise={exercise} />
  const name = exercise?.name ?? '?'
  return (
    <span className="thumb placeholder" style={{ '--hue': hueOf(name) } as React.CSSProperties}>
      {name.charAt(0).toUpperCase()}
    </span>
  )
}
