import { t, LANG } from '../i18n'
import type { Exercise } from '../types'
import { EXTRA_EXERCISES } from './exercises.extra'
import { MUSCLE_OVERRIDES, checkOverrideIds } from './muscleOverrides'
import { splitSecondary } from './muscleTiers'
import drawings from './exerciseImages.generated.json'
import generated from './exercises.generated.json'
import { HIDDEN_EXERCISES } from './hiddenExercises'
import { EXERCISE_GRIPS, MERGED_IDS, NAME_OVERRIDES, gripLabel } from './variants'

// --- Zeichnungen -------------------------------------------------------------

/** Übung → [Zeichnung, Anzahl Positionen]; erzeugt von scripts/build-exercise-images.py. */
const DRAWINGS = drawings as unknown as Record<string, [key: string, frames: number] | undefined>

/** Adresse einer Zeichnung in public/exercises/. */
export const imageUrl = (file: string) => `${import.meta.env.BASE_URL}exercises/${file}`

/** Zeichnungen der Positionen einer Übung; leer, wenn es keine passende gibt (dann Muskelgrafik). */
const drawingFiles = (id: string) => {
  const [key, frames] = DRAWINGS[id] ?? ['', 0]
  return Array.from({ length: frames }, (_, i) => `${key}-${i + 1}.webp`)
}

/** Kräftiger gezeichnetes, eng beschnittenes Listenbild. */
export const thumbUrl = (id: string) => {
  const drawing = DRAWINGS[id]
  return drawing ? imageUrl(`${drawing[0]}-t.webp`) : null
}

// --- Deutsche Bezeichnungen -------------------------------------------------

export const MUSCLES = [
  'Brust',
  'Latissimus', 'Oberer Rücken', 'Trapez', 'Unterer Rücken',
  'Vordere Schulter', 'Seitliche Schulter', 'Hintere Schulter',
  'Bizeps', 'Trizeps', 'Unterarme', 'Quadrizeps', 'Beinbeuger', 'Gesäss', 'Waden', 'Hüfte', 'Core', 'Nacken',
  'Rotatorenmanschette',
] as const

/**
 * Muskel-Schlüssel → Muskelgruppe. Neben den englischen Schlüsseln der Datenbank gibt es eigene
 * Schlüssel für die Schulterköpfe und die Rotatorenmanschette (für Korrekturen einzelner Übungen).
 * «shoulders» fehlt hier: Die Datenbank kennt keine Schulterköpfe, die Gruppe wird aus dem
 * Übungsnamen geschätzt (siehe `muscleGroupOf`).
 */
const MUSCLE_GROUP: Record<string, string> = {
  chest: 'Brust',
  lats: 'Latissimus',
  'middle back': 'Oberer Rücken',
  'lower back': 'Unterer Rücken',
  traps: 'Trapez',
  biceps: 'Bizeps',
  triceps: 'Trizeps',
  forearms: 'Unterarme',
  quadriceps: 'Quadrizeps',
  hamstrings: 'Beinbeuger',
  glutes: 'Gesäss',
  calves: 'Waden',
  adductors: 'Hüfte',
  // Abduktoren-Übungen trainieren vor allem den Gluteus medius.
  abductors: 'Gesäss',
  abdominals: 'Core',
  neck: 'Nacken',
  'delt-front': 'Vordere Schulter',
  'delt-side': 'Seitliche Schulter',
  'delt-rear': 'Hintere Schulter',
  'rotator cuff': 'Rotatorenmanschette',
}

/**
 * Frühere Gruppe «Beine» → passende Untergruppe, geschätzt aus dem Übungsnamen
 * (für eigene Übungen und alte Backups); sonst Quadrizeps.
 */
export function splitLegGroup(muscle: string, name: string): string {
  if (muscle !== 'Beine') return muscle
  const n = name.toLowerCase()
  if (/calf|calves|wade|toe raise|tibialis/.test(n)) return 'Waden'
  if (/hip thrust|glute|gesäss|gesass|kickback|bridge|\bpo\b|abduct/.test(n)) return 'Gesäss'
  if (/leg curl|hamstring|nordic|romanian|rumänisch|good morning|beinbeuger/.test(n)) return 'Beinbeuger'
  if (/adduct|hüfte|innenschenkel/.test(n)) return 'Hüfte'
  return 'Quadrizeps'
}

const BACK_KEYS = new Set(['lats', 'middle back', 'traps'])

/**
 * Schulterkopf, geschätzt aus dem Übungsnamen. Passt kein Muster: hintere Schulter bei
 * Rückenübungen (Rudern, Ziehen), sonst vordere Schulter (Drücken).
 */
function shoulderGroup(name: string, primary: readonly string[] = []): string {
  const n = name.toLowerCase()
  if (/rear|reverse|face pull|back fl|pull apart|bent over|external rotation|hintere/.test(n)) return 'Hintere Schulter'
  if (/lateral|side|deltoid raise|upright|row to neck|scaption|crucifix|iron cross|seitheben|seitlich/.test(n)) return 'Seitliche Schulter'
  if (/front|press|push|raise|frontheben|drücken/.test(n)) return 'Vordere Schulter'
  return primary.some((k) => BACK_KEYS.has(k)) ? 'Hintere Schulter' : 'Vordere Schulter'
}

/** Muskel-Schlüssel → Muskelgruppe für diese Übung (bei «shoulders» aus dem Namen geschätzt). */
export function muscleGroupOf(key: string, ex: { name: string; primary: readonly string[] }): string | undefined {
  return key === 'shoulders' ? shoulderGroup(ex.name, ex.primary) : MUSCLE_GROUP[key]
}

/**
 * Frühere Gruppen «Beine», «Rücken» und «Schultern» → passende Untergruppe, geschätzt aus dem
 * Übungsnamen (für eigene Übungen und alte Backups).
 */
export function splitOldGroup(muscle: string, name: string): string {
  if (muscle === 'Beine') return splitLegGroup(muscle, name)
  if (muscle === 'Schultern') return shoulderGroup(name)
  if (muscle !== 'Rücken') return muscle
  const n = name.toLowerCase()
  if (/pull-?up|chin-?up|klimmzug|pulldown|\blat\b|latzug|pullover|straight arm|front lever|\bhang|\bhäng/.test(n)) return 'Latissimus'
  if (/shrug|schulterheben|trapez/.test(n)) return 'Trapez'
  if (/hyperext|back extension|rückenstrecker|good morning|deadlift|kreuzheben|superman/.test(n)) return 'Unterer Rücken'
  return 'Oberer Rücken'
}

const MUSCLE_LABELS: Record<string, string> = {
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
  'delt-front': 'Vordere Schulter',
  'delt-side': 'Seitliche Schulter',
  'delt-rear': 'Hintere Schulter',
  'rotator cuff': 'Rotatorenmanschette',
}

/** Anzeigename eines Muskel-Schlüssels; bei «shoulders» der geschätzte Schulterkopf. */
export const muscleLabel = (key: string, ex: { name: string; primary: readonly string[] }) =>
  t(key === 'shoulders' ? shoulderGroup(ex.name, ex.primary) : (MUSCLE_LABELS[key] ?? key))

export const EQUIPMENT_LABELS: Record<string, string> = {
  barbell: t('Langhantel'),
  dumbbell: t('Kurzhantel'),
  cable: t('Kabelzug'),
  machine: t('Maschine'),
  'body only': t('Körpergewicht'),
  kettlebells: t('Kettlebell'),
  'e-z curl bar': t('SZ-Stange'),
  bands: t('Band'),
  'medicine ball': t('Medizinball'),
  'exercise ball': t('Gymnastikball'),
  'foam roll': t('Faszienrolle'),
  other: t('Sonstiges'),
}

export const CATEGORY_LABELS: Record<string, string> = {
  strength: t('Kraft'),
  powerlifting: t('Powerlifting'),
  'olympic weightlifting': t('Gewichtheben'),
  strongman: t('Strongman'),
  plyometrics: t('Plyometrie'),
  stretching: t('Dehnen'),
  cardio: t('Cardio'),
}

export const LEVEL_LABELS: Record<string, string> = {
  beginner: t('Anfänger'),
  intermediate: t('Fortgeschritten'),
  expert: t('Experte'),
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
}

/** Haupt-, Neben- und leicht beteiligte Muskeln: von Hand geprüft (muscleOverrides.ts) oder nach Regel. */
const musclesOf = (e: { id: string; primary: string[]; secondary: string[] }) =>
  MUSCLE_OVERRIDES[e.id] ?? { primary: e.primary, ...splitSecondary(e.primary, e.secondary) }

export const EXERCISES: Exercise[] = [
  ...(generated as GeneratedExercise[]).map((e) => {
    const m = musclesOf(e)
    const muscle = muscleGroupOf(m.primary[0], { name: e.name, primary: m.primary }) ?? 'Sonstige'
    return { ...e, ...m, muscle, images: drawingFiles(e.id), name: NAME_OVERRIDES[e.id] ?? e.name, ...(HIDDEN_EXERCISES.has(e.id) && { hidden: true }) }
  }),
  ...EXTRA_EXERCISES.map((e) => ({ ...e, ...musclesOf(e) })),
]

if (import.meta.env.DEV) {
  checkOverrideIds(EXERCISES.map((e) => e.id))
  const ids = new Set(EXERCISES.map((e) => e.id))
  const unknown = [...HIDDEN_EXERCISES, ...Object.keys(EXERCISE_GRIPS), ...Object.values(MERGED_IDS).map((m) => m.id)].filter(
    (id) => !ids.has(id),
  )
  const hiddenTargets = Object.values(MERGED_IDS).filter((m) => HIDDEN_EXERCISES.has(m.id) || !EXERCISE_GRIPS[m.id]?.includes(m.grip))
  if (unknown.length || hiddenTargets.length) console.error('Übungsvarianten fehlerhaft:', unknown, hiddenTargets)
}

const mapCache = new WeakMap<Exercise[], Map<string, Exercise>>()

/** Alle Übungen (Bibliothek und eigene) nach ID; je Liste eigener Übungen nur einmal aufgebaut. */
export function buildExerciseMap(custom: Exercise[]): Map<string, Exercise> {
  let map = mapCache.get(custom)
  if (!map) {
    map = new Map([...EXERCISES, ...custom].map((e) => [e.id, e]))
    mapCache.set(custom, map)
  }
  return map
}

export const exerciseName = (map: Map<string, Exercise>, id: string) => map.get(id)?.name ?? t('Unbekannte Übung')

/** Name eines Eintrags mit gewähltem Griff, z. B. «Lat Pulldown · V-Griff (Dreieck)». */
export const entryName = (map: Map<string, Exercise>, e: { exerciseId: string; grip?: string }) => {
  const grip = gripLabel(e.grip)
  return grip ? `${exerciseName(map, e.exerciseId)} · ${grip}` : exerciseName(map, e.exerciseId)
}

let instructionsPromise: Promise<Record<string, string[]>> | null = null

/** Lädt die Anleitungen in der gewählten Sprache erst bei Bedarf (eigener Chunk). */
export function loadInstructions() {
  instructionsPromise ??= (LANG === 'en' ? import('./instructions.en.json') : import('./instructions.de.json')).then(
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
