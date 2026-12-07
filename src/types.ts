export type SetType = 'normal' | 'warmup' | 'failure' | 'drop'

export interface Exercise {
  id: string
  name: string
  /** Deutsche Muskelgruppe für Filter, z. B. "Brust". */
  muscle: string
  /** Equipment-Schlüssel der Datenbank, z. B. "barbell" (Labels in data/exercises.ts). */
  equipment: string | null
  category: string | null
  level: string | null
  /** Muskeln als englische Schlüssel der Datenbank, z. B. "quadriceps". */
  primary: string[]
  secondary: string[]
  /** Relative Bildpfade der Datenbank, siehe imageUrl(). */
  images: string[]
  /** Fest hinterlegte Anleitung (nur Zusatz-Übungen); sonst lazy aus instructions.de.json. */
  instructions?: string[]
  custom?: boolean
  /** Eigene Übungen: Freitext-Beschreibung und Foto-ID in IndexedDB. */
  description?: string
  photoId?: string | null
}

export interface SetEntry {
  id: string
  type: SetType
  weight: number | null
  reps: number | null
  /** Nur im laufenden Training relevant; in Routinen immer false. */
  done: boolean
}

export interface ExerciseEntry {
  id: string
  exerciseId: string
  restSeconds: number
  sets: SetEntry[]
  /** Notiz nur für diese Routine bzw. dieses Training. */
  note?: string
  /** Übungen mit gleicher ID bilden einen Supersatz. */
  supersetId?: string | null
}

export type WeightUnit = 'kg' | 'lbs'
export type BarId = 'olympic' | 'women' | 'ez' | 'trap' | 'none'

/** Einstellungen, die an der Übung selbst hängen und überall gelten. */
export interface ExercisePrefs {
  stickyNote?: string
  unit?: WeightUnit
  bar?: BarId
}

export interface Template {
  id: string
  name: string
  /** Notiz und Ort (z. B. Gym) für die ganze Routine. */
  note?: string
  location?: string
  exercises: ExerciseEntry[]
  createdAt: number
  updatedAt: number
}

export interface Workout {
  id: string
  templateId: string | null
  name: string
  note?: string
  location?: string
  startedAt: number
  finishedAt: number | null
  exercises: ExerciseEntry[]
}

export interface RestTimer {
  setId: string
  endsAt: number
  duration: number
}
