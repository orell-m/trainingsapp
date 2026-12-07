import { cleanWorkoutText } from './legacyNotes'
import type { Exercise, ExercisePrefs, Template, Workout, WorkoutReview } from './types'

/** Inhalt einer Sicherungsdatei. Fotos eigener Übungen (IndexedDB) sind nicht enthalten. */
export interface BackupData {
  app: 'trainingsapp'
  version: 1
  exportedAt: string
  templates: Template[]
  workouts: Workout[]
  customExercises: Exercise[]
  exercisePrefs: Record<string, ExercisePrefs>
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** Zahl im erlaubten Bereich, sonst null. */
const inRange = (x: unknown, min: number, max: number) =>
  typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max ? x : null

/** Liest eine Review robust: fehlend oder kaputt → undefined, einzelne ungültige Werte → null. */
export function parseReview(raw: unknown): WorkoutReview | undefined {
  if (!isObj(raw)) return undefined
  const review: WorkoutReview = {
    rpe: inRange(raw.rpe, 0, 10),
    rating: inRange(raw.rating, 1, 5),
    energy: inRange(raw.energy, 1, 5),
    note: typeof raw.note === 'string' && raw.note.trim() ? raw.note : null,
  }
  return review.rpe == null && review.rating == null && review.energy == null && review.note == null
    ? undefined
    : review
}

export function buildBackup(s: {
  templates: Template[]
  workouts: Workout[]
  customExercises: Exercise[]
  exercisePrefs: Record<string, ExercisePrefs>
}): BackupData {
  return {
    app: 'trainingsapp',
    version: 1,
    exportedAt: new Date().toISOString(),
    templates: s.templates,
    workouts: s.workouts,
    customExercises: s.customExercises,
    exercisePrefs: s.exercisePrefs,
  }
}

const withId = (x: unknown): x is Record<string, unknown> & { id: string } => isObj(x) && typeof x.id === 'string'

/** Prüft eine Sicherungsdatei. Wirft einen Error mit verständlicher Meldung, wenn sie nicht passt. */
export function parseBackup(text: string): Omit<BackupData, 'app' | 'version' | 'exportedAt'> {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('Die Datei ist kein gültiges JSON.')
  }
  if (!isObj(raw)) throw new Error('Die Datei hat nicht das erwartete Format.')
  if (raw.app !== undefined && raw.app !== 'trainingsapp') throw new Error('Die Datei stammt nicht aus dieser App.')

  const list = (key: string) => (Array.isArray(raw[key]) ? (raw[key] as unknown[]).filter(withId) : [])

  const workouts = list('workouts')
    .filter((w) => Array.isArray(w.exercises) && typeof w.startedAt === 'number')
    .map((w) => cleanWorkoutText({ ...w, review: parseReview(w.review) } as unknown as Workout))
  const templates = list('templates').filter((t) => Array.isArray(t.exercises)) as unknown as Template[]

  return {
    templates,
    workouts,
    customExercises: list('customExercises') as unknown as Exercise[],
    exercisePrefs: isObj(raw.exercisePrefs) ? (raw.exercisePrefs as Record<string, ExercisePrefs>) : {},
  }
}

export function downloadBackup(data: BackupData) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `trainingsapp-export-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
