import { ask, notice } from './dialogs'
import { LANG, t } from './i18n'
import { cleanWorkoutText } from './legacyNotes'
import { migrateMergedEntry } from './data/variants'
import { MUSCLES, splitOldGroup } from './data/exercises'
import { parseSettings, type Settings } from './settings'
import { useStore } from './store'
import { GOAL_FOCI } from './goals'
import { DAY_MS, download, localDateStamp } from './utils'
import { BAR_TYPES } from './weights'
import type {
  BarId,
  Exercise,
  ExerciseEntry,
  ExercisePrefs,
  SetEntry,
  SetType,
  Folder,
  Goal,
  GoalFocus,
  Template,
  Workout,
  WorkoutReview,
} from './types'

/** Inhalt einer Sicherungsdatei. Fotos eigener Übungen (IndexedDB) sind nicht enthalten. */
export interface BackupData {
  app: 'trainingsapp'
  version: 1
  exportedAt: string
  templates: Template[]
  folders: Folder[]
  goals: Goal[]
  workouts: Workout[]
  customExercises: Exercise[]
  exercisePrefs: Record<string, ExercisePrefs>
  /** Fehlen in Sicherungen vor der Einstellungsseite. */
  profileName?: string
  settings?: Settings
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** Zahl im erlaubten Bereich, sonst null. */
const inRange = (x: unknown, min: number, max: number) =>
  typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max ? x : null

/** Liest eine Review robust: fehlend oder kaputt → undefined, einzelne ungültige Werte → null. */
function parseReview(raw: unknown): WorkoutReview | undefined {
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

function buildBackup(s: {
  templates: Template[]
  folders: Folder[]
  goals: Goal[]
  workouts: Workout[]
  customExercises: Exercise[]
  exercisePrefs: Record<string, ExercisePrefs>
  profileName: string
  settings: Settings
}): BackupData {
  return {
    app: 'trainingsapp',
    version: 1,
    exportedAt: new Date().toISOString(),
    templates: s.templates,
    folders: s.folders,
    goals: s.goals,
    workouts: s.workouts,
    customExercises: s.customExercises,
    exercisePrefs: s.exercisePrefs,
    profileName: s.profileName,
    settings: s.settings,
  }
}

const withId = (x: unknown): x is Record<string, unknown> & { id: string } => isObj(x) && typeof x.id === 'string'

// Jedes Feld wird einzeln geprüft und notfalls ersetzt: Ein kaputter Eintrag soll nach dem Import
// nicht dauerhaft gespeichert werden und die App beim Anzeigen zum Absturz bringen.
const str = (x: unknown) => (typeof x === 'string' ? x : undefined)
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null)
const strList = (x: unknown) => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : [])

const SET_TYPES: readonly SetType[] = ['normal', 'warmup', 'failure', 'drop']
const BAR_IDS = BAR_TYPES.map((b) => b.id)

/** done: Vorgabe, falls das Feld fehlt (Sets abgeschlossener Trainings gelten als erledigt). */
function parseSet(x: Record<string, unknown> & { id: string }, done: boolean): SetEntry {
  const set: SetEntry = {
    id: x.id,
    type: SET_TYPES.includes(x.type as SetType) ? (x.type as SetType) : 'normal',
    weight: num(x.weight),
    reps: num(x.reps),
    done: typeof x.done === 'boolean' ? x.done : done,
  }
  const seconds = num(x.seconds)
  if (seconds != null) set.seconds = seconds
  if (x.outlier === true) set.outlier = true
  return set
}

function parseExercises(raw: unknown, done: boolean): ExerciseEntry[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter(withId)
    .filter((e) => typeof e.exerciseId === 'string')
    .map((e) =>
      // Ältere Sicherungen enthalten noch eigenständige Griff-Varianten (z. B. «V-Bar Pulldown»).
      migrateMergedEntry({
        id: e.id,
        exerciseId: e.exerciseId as string,
        restSeconds: num(e.restSeconds) ?? 120,
        sets: Array.isArray(e.sets) ? e.sets.filter(withId).map((x) => parseSet(x, done)) : [],
        note: str(e.note),
        supersetId: str(e.supersetId) ?? null,
        grip: str(e.grip),
      }),
    )
}

function parseWorkout(w: Record<string, unknown> & { id: string }): Workout | null {
  const startedAt = num(w.startedAt)
  if (startedAt == null || !Array.isArray(w.exercises)) return null
  return cleanWorkoutText({
    id: w.id,
    templateId: str(w.templateId) ?? null,
    name: str(w.name)?.trim() || 'Training',
    note: str(w.note),
    location: str(w.location),
    unit: w.unit === 'kg' || w.unit === 'lbs' ? w.unit : undefined,
    startedAt,
    finishedAt: num(w.finishedAt),
    // Abgeschlossene Trainings enthalten nur Übungen mit mindestens einem Set.
    exercises: parseExercises(w.exercises, true).filter((e) => e.sets.length > 0),
    review: parseReview(w.review),
  })
}

/** Wochenplan: Array aus genau 7 Einträgen (Text oder null); sonst verworfen. */
function parseSchedule(v: unknown): (string | null)[] | undefined {
  if (!Array.isArray(v) || v.length !== 7) return undefined
  const days = v.map((x) => (typeof x === 'string' && x ? x : null))
  return days.some((x) => x != null) ? days : undefined
}

function parseFolder(f: Record<string, unknown> & { id: string }): Folder {
  const perWeek = num(f.perWeek)
  const schedule = parseSchedule(f.schedule)
  return {
    id: f.id,
    name: str(f.name)?.trim() || 'Ordner',
    active: f.active === true,
    ...(perWeek != null && perWeek >= 1 && perWeek <= 7 ? { perWeek } : {}),
    ...(schedule ? { schedule } : {}),
    createdAt: num(f.createdAt) ?? Date.now(),
  }
}

const FOCUS_IDS = GOAL_FOCI.map((f) => f.value)

function parseGoal(g: Record<string, unknown> & { id: string }): Goal | null {
  const startedAt = num(g.startedAt)
  if (startedAt == null) return null
  const endedAt = num(g.endedAt)
  return {
    id: g.id,
    focus: FOCUS_IDS.includes(g.focus as GoalFocus) ? (g.focus as GoalFocus) : 'custom',
    text: str(g.text)?.trim() || undefined,
    note: str(g.note)?.trim() || undefined,
    startedAt,
    endedAt: endedAt == null ? null : Math.max(endedAt, startedAt),
  }
}

function parseTemplate(t: Record<string, unknown> & { id: string }): Template | null {
  if (!Array.isArray(t.exercises)) return null
  const createdAt = num(t.createdAt) ?? Date.now()
  return {
    id: t.id,
    name: str(t.name)?.trim() || 'Routine',
    note: str(t.note),
    location: str(t.location),
    folderId: str(t.folderId) ?? null,
    // In Routinen ist kein Set abgehakt.
    exercises: parseExercises(t.exercises, false).map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, done: false })) })),
    createdAt,
    updatedAt: num(t.updatedAt) ?? createdAt,
  }
}

function parseCustomExercise(e: Record<string, unknown> & { id: string }): Exercise | null {
  const name = str(e.name)?.trim()
  if (!name) return null
  return {
    id: e.id,
    name,
    muscle: splitOldGroup(str(e.muscle) || MUSCLES[0], name),
    equipment: str(e.equipment) ?? null,
    category: str(e.category) ?? null,
    level: str(e.level) ?? null,
    primary: strList(e.primary),
    secondary: strList(e.secondary),
    images: strList(e.images),
    custom: true,
    tracking: e.tracking === 'time' ? 'time' : undefined,
    description: str(e.description) ?? '',
    // Fotos sind nicht in der Sicherung enthalten; auf demselben Gerät liegen sie aber noch in IndexedDB.
    photoId: str(e.photoId) ?? null,
  }
}

function parsePrefs(raw: unknown): Record<string, ExercisePrefs> {
  if (!isObj(raw)) return {}
  const out: Record<string, ExercisePrefs> = {}
  for (const [id, p] of Object.entries(raw)) {
    if (!isObj(p)) continue
    const prefs: ExercisePrefs = {}
    if (p.unit === 'kg' || p.unit === 'lbs') prefs.unit = p.unit
    if (BAR_IDS.includes(p.bar as BarId)) prefs.bar = p.bar as BarId
    if (str(p.stickyNote)?.trim()) prefs.stickyNote = p.stickyNote as string
    if (Object.keys(prefs).length) out[id] = prefs
  }
  return out
}

const isSome = <T,>(x: T | null): x is T => x != null

/** Prüft eine Sicherungsdatei. Wirft einen Error mit verständlicher Meldung, wenn sie nicht passt. */
export function parseBackup(text: string): Omit<BackupData, 'app' | 'version' | 'exportedAt'> {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error(t('Die Datei ist kein gültiges JSON.'))
  }
  if (!isObj(raw)) throw new Error(t('Die Datei hat nicht das erwartete Format.'))
  if (raw.app !== undefined && raw.app !== 'trainingsapp') throw new Error(t('Die Datei stammt nicht aus dieser App.'))

  const list = (key: string) => (Array.isArray(raw[key]) ? (raw[key] as unknown[]).filter(withId) : [])

  return {
    templates: list('templates').map(parseTemplate).filter(isSome),
    folders: list('folders').map(parseFolder),
    goals: list('goals').map(parseGoal).filter(isSome),
    workouts: list('workouts').map(parseWorkout).filter(isSome),
    customExercises: list('customExercises').map(parseCustomExercise).filter(isSome),
    exercisePrefs: parsePrefs(raw.exercisePrefs),
    profileName: str(raw.profileName)?.trim() || undefined,
    settings: isObj(raw.settings) ? parseSettings(raw.settings) : undefined,
  }
}

/** Exportiert alle Daten als Datei und merkt sich den Zeitpunkt für die Sicherungs-Erinnerung. */
export function exportAll() {
  const s = useStore.getState()
  const name = `trainingsapp-export-${localDateStamp()}.json`
  download(JSON.stringify(buildBackup(s), null, 2), 'application/json', name)
  s.markBackup()
}

/** Liest eine Sicherungsdatei, fragt nach und fügt ihren Inhalt hinzu. */
export async function importFile(file: File | undefined) {
  if (!file) return
  try {
    const data = parseBackup(await file.text())
    const ok = await ask(
      t('{n} Training(s) und {m} Routine(n) gefunden. Zu deinen Daten hinzufügen? Vorhandene bleiben unverändert.', {
        n: data.workouts.length,
        m: data.templates.length,
      }),
      { confirmLabel: t('Hinzufügen') },
    )
    if (!ok) return
    const added = useStore.getState().importData(data)
    await notice(t('{n} Training(s) und {m} Routine(n) hinzugefügt.', { n: added.workouts, m: added.templates }))
    // Bringt die Sicherung eine andere Sprache mit, gilt sie erst nach dem Neuladen.
    if (useStore.getState().settings.language !== LANG) location.reload()
  } catch (e) {
    await notice(e instanceof Error ? e.message : t('Import fehlgeschlagen.'))
  }
}

/** Ab so vielen Tagen ohne Export erscheint die Erinnerung; «Später» blendet sie so lange aus. */
const BACKUP_REMIND_DAYS = 14
const BACKUP_SNOOZE_DAYS = 7

/** true, wenn an eine Sicherung erinnert werden soll. */
export function backupDue(
  s: { workouts: unknown[]; lastBackupAt: number | null; backupSnoozedAt: number | null },
  now: number,
) {
  if (!s.workouts.length) return false
  if (s.backupSnoozedAt != null && now - s.backupSnoozedAt < BACKUP_SNOOZE_DAYS * DAY_MS) return false
  return s.lastBackupAt == null || now - s.lastBackupAt >= BACKUP_REMIND_DAYS * DAY_MS
}
