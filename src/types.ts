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
  /** Leicht beteiligt, von Hand geprüft (muscleOverrides.ts): zählt in der Statistik ¼. */
  minor?: string[]
  /** Kaum beteiligt: wird angezeigt, zählt in der Statistik nicht. Fehlt bei eigenen Übungen. */
  tertiary?: string[]
  /** Dateinamen der Zeichnungen, siehe imageUrl(); leer, wenn es keine gibt. */
  images: string[]
  /** Fest hinterlegte Anleitung (nur Zusatz-Übungen); sonst lazy aus instructions.de.json. */
  instructions?: string[]
  custom?: boolean
  /** Ausgeblendet (Streichliste): nicht in der Auswahl, ausser die Übung wird schon verwendet. */
  hidden?: boolean
  /** 'time': Sätze werden nur als Zeit (Sekunden) erfasst, ohne Gewicht und Wiederholungen. */
  tracking?: 'time'
  /** Eigene Übungen: Freitext-Beschreibung und Foto-ID in IndexedDB. */
  description?: string
  photoId?: string | null
}

export interface SetEntry {
  id: string
  type: SetType
  weight: number | null
  reps: number | null
  /** Dauer in Sekunden; nur bei Übungen mit tracking 'time'. */
  seconds?: number | null
  /** Nur im laufenden Training relevant; in Routinen immer false. */
  done: boolean
  /** Ausreisser (z. B. falsch abgelesen): bleibt im Verlauf sichtbar, zählt aber in keiner Auswertung. */
  outlier?: boolean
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
  /** Griff bzw. Aufsatz am Kabelzug, z. B. «rope» (siehe data/variants.ts). */
  grip?: string
}

export type WeightUnit = 'kg' | 'lbs'
export type BarId = 'olympic' | 'women' | 'ez' | 'trap' | 'none'

/** Einstellungen, die an der Übung selbst hängen und überall gelten. */
export interface ExercisePrefs {
  stickyNote?: string
  unit?: WeightUnit
  bar?: BarId
}

/** Routinenordner, z. B. «Push Pull Leg»; enthält mehrere Routinen. Höchstens ein Ordner ist aktiv. */
export interface Folder {
  id: string
  name: string
  active?: boolean
  /** Alter Wert: geplante Trainings pro Woche; nur Rückfall, solange kein Wochenplan gesetzt ist. */
  perWeek?: number
  /** Wochenplan: 7 Einträge, Index 0 = Montag … 6 = Sonntag; Routinen-ID oder null (Ruhetag). */
  schedule?: (string | null)[]
  createdAt: number
}

export interface Template {
  id: string
  name: string
  /** Ordner, in dem die Routine liegt (null/fehlend: ohne Ordner). */
  folderId?: string | null
  /** Notiz und Ort (z. B. Gym) für die ganze Routine. */
  note?: string
  location?: string
  exercises: ExerciseEntry[]
  createdAt: number
  updatedAt: number
}

/** Rückmeldung am Ende eines Trainings. Fehlende Angaben sind null. */
export interface WorkoutReview {
  /** Session-RPE, 0–10: wie hart das Training insgesamt war. */
  rpe: number | null
  /** 1–5 Sterne: wie gut das Training lief. */
  rating: number | null
  /** 1–5: wie fit man sich vor dem Training gefühlt hat. */
  energy: number | null
  note: string | null
}

export interface Workout {
  id: string
  templateId: string | null
  name: string
  note?: string
  location?: string
  /** Einheit, in der dieses Training erfasst und angezeigt wird (gespeichert wird immer in kg). Fehlt: Einstellung der Übung. */
  unit?: WeightUnit
  startedAt: number
  finishedAt: number | null
  exercises: ExerciseEntry[]
  /** Fehlt bei älteren Trainings und wenn die Review übersprungen wurde. */
  review?: WorkoutReview
}

export interface RestTimer {
  setId: string
  endsAt: number
  duration: number
}

/** Schwerpunkt eines Trainingsziels. */
export type GoalFocus = 'muscle' | 'strength' | 'fatloss' | 'maintain' | 'comeback' | 'custom'

/** Trainingsziel mit Gültigkeitszeitraum. Höchstens ein Ziel hat kein Ende (das aktuelle). */
export interface Goal {
  id: string
  focus: GoalFocus
  /** Eigene Beschreibung, z. B. «Brust und Schultern, 3× pro Woche»; bei «Eigenes» der Titel. */
  text?: string
  note?: string
  startedAt: number
  /** null: gilt noch. */
  endedAt: number | null
}
