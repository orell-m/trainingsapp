import { imageUrl } from '../data/exercises'
import { usePhoto } from '../photos'
import type { Exercise } from '../types'

/** Rundes Vorschaubild: eigenes Foto, sonst erstes Datenbankbild, sonst Anfangsbuchstabe. */
export function ExerciseThumb({ exercise }: { exercise: Exercise | undefined }) {
  const photo = usePhoto(exercise?.photoId)
  const src = photo ?? (exercise?.images[0] ? imageUrl(exercise.images[0]) : null)
  if (src) return <img className="thumb" src={src} alt="" loading="lazy" decoding="async" />
  return <span className="thumb placeholder">{exercise?.name.charAt(0) ?? '?'}</span>
}
