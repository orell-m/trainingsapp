import type { Exercise } from '../types'
import { EXTRA_EXERCISES } from './exercises.extra'
import { splitSecondary } from './muscleTiers'
import generated from './exercises.generated.json'

/** Commit der free-exercise-db (Unlicense), siehe scripts/build-exercises.mjs. */
const SOURCE_COMMIT = 'f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5'

export const imageUrl = (path: string) =>
  `https://raw.githubusercontent.com/yuhonas/free-exercise-db/${SOURCE_COMMIT}/exercises/${path}`

// --- Deutsche Bezeichnungen -------------------------------------------------

export const MUSCLES = ['Brust', 'Rücken', 'Schultern', 'Bizeps', 'Trizeps', 'Unterarme', 'Quadrizeps', 'Beinbeuger', 'Gesäss', 'Waden', 'Hüfte', 'Core', 'Nacken'] as const

/** Muskel der Datenbank (englischer Schlüssel) → Muskelgruppe. */
export const MUSCLE_GROUP: Record<string, string> = {
  chest: 'Brust',
  lats: 'Rücken',
  'middle back': 'Rücken',
  'lower back': 'Rücken',
  traps: 'Rücken',
  shoulders: 'Schultern',
  biceps: 'Bizeps',
  triceps: 'Trizeps',
  forearms: 'Unterarme',
  quadriceps: 'Quadrizeps',
  hamstrings: 'Beinbeuger',
  glutes: 'Gesäss',
  calves: 'Waden',
  adductors: 'Hüfte',
  abductors: 'Hüfte',
  abdominals: 'Core',
  neck: 'Nacken',
}

/**
 * Frühere Gruppe «Beine» → passende Untergruppe, geschätzt aus dem Übungsnamen
 * (für eigene Übungen und alte Backups); sonst Quadrizeps.
 */
export function splitLegGroup(muscle: string, name: string): string {
  if (muscle !== 'Beine') return muscle
  const n = name.toLowerCase()
  if (/calf|calves|wade|toe raise|tibialis/.test(n)) return 'Waden'
  if (/hip thrust|glute|gesäss|gesass|kickback|bridge|\bpo\b/.test(n)) return 'Gesäss'
  if (/leg curl|hamstring|nordic|romanian|rumänisch|good morning|beinbeuger/.test(n)) return 'Beinbeuger'
  if (/adduct|abduct|hüfte|innenschenkel/.test(n)) return 'Hüfte'
  return 'Quadrizeps'
}

export const MUSCLE_LABELS: Record<string, string> = {
  chest: 'Brust',
  lats: 'Latissimus',
  'middle back': 'Oberer Rücken',
  'lower back': 'Unterer Rücken',
  traps: 'Trapez',
  shoulders: 'Schultern',
  biceps: 'Bizeps',
  triceps: 'Trizeps',
  forearms: 'Unterarme',
  quadriceps: 'Quadrizeps',
  hamstrings: 'Beinbeuger',
  glutes: 'Gesäss',
  calves: 'Waden',
  adductors: 'Adduktoren',
  abductors: 'Abduktoren',
  abdominals: 'Bauch',
  neck: 'Nacken',
}

export const EQUIPMENT_LABELS: Record<string, string> = {
  barbell: 'Langhantel',
  dumbbell: 'Kurzhantel',
  cable: 'Kabelzug',
  machine: 'Maschine',
  'body only': 'Körpergewicht',
  kettlebells: 'Kettlebell',
  'e-z curl bar': 'SZ-Stange',
  bands: 'Band',
  'medicine ball': 'Medizinball',
  'exercise ball': 'Gymnastikball',
  'foam roll': 'Faszienrolle',
  other: 'Sonstiges',
}

export const CATEGORY_LABELS: Record<string, string> = {
  strength: 'Kraft',
  powerlifting: 'Powerlifting',
  'olympic weightlifting': 'Gewichtheben',
  strongman: 'Strongman',
  plyometrics: 'Plyometrie',
  stretching: 'Dehnen',
  cardio: 'Cardio',
}

export const LEVEL_LABELS: Record<string, string> = {
  beginner: 'Anfänger',
  intermediate: 'Fortgeschritten',
  expert: 'Experte',
}

const STRENGTH_CATEGORIES = new Set(['strength', 'powerlifting', 'olympic weightlifting', 'strongman'])

/** Eigene und Zusatz-Übungen zählen immer als Kraftübung. */
export const isStrength = (e: Exercise) => !e.category || STRENGTH_CATEGORIES.has(e.category)

// --- Datenbank ---------------------------------------------------------------

interface GeneratedExercise {
  id: string
  name: string
  category: string
  equipment: string | null
  level: string
  primary: string[]
  secondary: string[]
  images: string[]
}

export const EXERCISES: Exercise[] = [
  ...(generated as GeneratedExercise[]).map((e) => ({
    ...e,
    ...splitSecondary(e.id, e.primary, e.secondary),
    muscle: MUSCLE_GROUP[e.primary[0]] ?? 'Sonstige',
  })),
  ...EXTRA_EXERCISES.map((e) => ({ ...e, ...splitSecondary(e.id, e.primary, e.secondary) })),
]

let instructionsPromise: Promise<Record<string, string[]>> | null = null

/** Lädt die deutschen Anleitungen erst bei Bedarf (eigener Chunk). */
export function loadInstructions() {
  instructionsPromise ??= import('./instructions.de.json').then(
    (m) => m.default as Record<string, string[]>,
  )
  return instructionsPromise
}

/** IDs der ersten App-Version → IDs der Datenbank (für die Migration gespeicherter Daten). */
export const LEGACY_IDS: Record<string, string> = {
  'bench-press-barbell': 'Barbell_Bench_Press_-_Medium_Grip',
  'bench-press-dumbbell': 'Dumbbell_Bench_Press',
  'incline-bench-press-barbell': 'Barbell_Incline_Bench_Press_-_Medium_Grip',
  'incline-bench-press-dumbbell': 'Incline_Dumbbell_Press',
  'chest-press-machine': 'Machine_Bench_Press',
  'chest-fly-cable': 'Flat_Bench_Cable_Flyes',
  'chest-fly-machine': 'Butterfly',
  'chest-dip': 'Dips_-_Chest_Version',
  'push-up': 'Pushups',
  'deadlift-barbell': 'Barbell_Deadlift',
  'pull-up': 'Pullups',
  'chin-up': 'Chin-Up',
  'lat-pulldown-cable': 'Wide-Grip_Lat_Pulldown',
  'bent-over-row-barbell': 'Bent_Over_Barbell_Row',
  'seated-row-cable': 'Seated_Cable_Rows',
  'single-arm-row-dumbbell': 'One-Arm_Dumbbell_Row',
  't-bar-row': 'T-Bar_Row_with_Handle',
  'face-pull-cable': 'Face_Pull',
  'overhead-press-barbell': 'Standing_Military_Press',
  'shoulder-press-dumbbell': 'Dumbbell_Shoulder_Press',
  'shoulder-press-machine': 'Machine_Shoulder_Military_Press',
  'lateral-raise-dumbbell': 'Side_Lateral_Raise',
  'lateral-raise-cable': 'Cable_Seated_Lateral_Raise',
  'rear-delt-fly-machine': 'Reverse_Machine_Flyes',
  'front-raise-dumbbell': 'Front_Dumbbell_Raise',
  'arnold-press-dumbbell': 'Arnold_Dumbbell_Press',
  'bicep-curl-barbell': 'Barbell_Curl',
  'bicep-curl-dumbbell': 'Dumbbell_Bicep_Curl',
  'hammer-curl-dumbbell': 'Hammer_Curls',
  'bayesian-curl-cable': 'extra-bayesian-curl-cable',
  'preacher-curl-ez-bar': 'Preacher_Curl',
  'incline-curl-dumbbell': 'Incline_Dumbbell_Curl',
  'triceps-pushdown-cable': 'Triceps_Pushdown',
  'overhead-triceps-extension-cable': 'Cable_Rope_Overhead_Triceps_Extension',
  'skullcrusher-ez-bar': 'EZ-Bar_Skullcrusher',
  'close-grip-bench-press-barbell': 'Close-Grip_Barbell_Bench_Press',
  'triceps-dip': 'Dips_-_Triceps_Version',
  'squat-barbell': 'Barbell_Squat',
  'front-squat-barbell': 'Front_Barbell_Squat',
  'hack-squat-machine': 'Hack_Squat',
  'leg-press-machine': 'Leg_Press',
  'romanian-deadlift-barbell': 'Romanian_Deadlift',
  'bulgarian-split-squat-dumbbell': 'Split_Squat_with_Dumbbells',
  'walking-lunge-dumbbell': 'Dumbbell_Lunges',
  'leg-extension-machine': 'Leg_Extensions',
  'leg-curl-machine': 'Lying_Leg_Curls',
  'hip-thrust-barbell': 'Barbell_Hip_Thrust',
  'calf-raise-machine': 'Standing_Calf_Raises',
  plank: 'Plank',
  'crunch-cable': 'Cable_Crunch',
  'hanging-leg-raise': 'Hanging_Leg_Raise',
  'ab-wheel': 'Ab_Roller',
}
