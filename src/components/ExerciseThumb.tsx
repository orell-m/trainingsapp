import { useState } from 'react'
import { imageUrl } from '../data/exercises'
import { usePhoto } from '../photos'
import type { Exercise } from '../types'

/** Stabiler Farbton (0–359) aus dem Namen: dieselbe Übung hat immer dieselbe Farbe. */
function hueOf(name: string) {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360
  return h
}

/** Rundes Vorschaubild: eigenes Foto, sonst erstes Datenbankbild, sonst Anfangsbuchstabe. */
export function ExerciseThumb({ exercise }: { exercise: Exercise | undefined }) {
  const photo = usePhoto(exercise?.photoId)
  const src = photo ?? (exercise?.images[0] ? imageUrl(exercise.images[0]) : null)
  // Lädt ein Bild nicht (offline, fehlende Datei), erscheint der Platzhalter statt eines leeren Kreises.
  const [failed, setFailed] = useState<string | null>(null)
  if (src && failed !== src) {
    return <img className="thumb" src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(src)} />
  }
  const name = exercise?.name ?? '?'
  return (
    <span className="thumb placeholder" style={{ '--hue': hueOf(name) } as React.CSSProperties}>
      {name.charAt(0).toUpperCase()}
    </span>
  )
}
