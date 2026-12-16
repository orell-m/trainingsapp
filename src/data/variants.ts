import { t } from '../i18n'

/**
 * Griffe bzw. Aufsätze am Kabelzug. Übungen, die sich nur im Griff unterscheiden, sind zu einer
 * Übung zusammengeführt; der Griff wird pro Eintrag in Routine und Training gewählt.
 */
export const GRIPS: Record<string, string> = {
  'bar-wide': t('Lange Stange, breit'),
  'bar-narrow': t('Lange Stange, eng'),
  'bar-straight': t('Gerade Stange'),
  'bar-underhand': t('Stange im Untergriff'),
  ez: t('SZ-Stange'),
  rope: t('Seil'),
  v: t('V-Griff (Dreieck)'),
  'neutral-wide': t('Parallelgriff, breit'),
  'neutral-narrow': t('Parallelgriff, eng'),
  single: t('Einzelgriff'),
}

/** Übung → wählbare Griffe (in dieser Reihenfolge angezeigt). */
export const EXERCISE_GRIPS: Record<string, string[]> = {
  'Wide-Grip_Lat_Pulldown': ['bar-wide', 'bar-narrow', 'bar-underhand', 'neutral-wide', 'neutral-narrow', 'v'],
  Seated_Cable_Rows: ['v', 'neutral-wide', 'bar-wide', 'bar-underhand', 'rope'],
  Triceps_Pushdown: ['bar-straight', 'ez', 'rope', 'v', 'bar-underhand'],
  Cable_Rope_Overhead_Triceps_Extension: ['rope', 'bar-straight', 'ez'],
  Standing_Biceps_Cable_Curl: ['bar-straight', 'ez', 'rope', 'single'],
  Cable_Preacher_Curl: ['bar-straight', 'ez', 'single'],
  'Straight-Arm_Pulldown': ['bar-straight', 'rope'],
  Upright_Cable_Row: ['bar-straight', 'ez', 'rope'],
}

/** Neue Namen für Übungen, deren Datenbankname einen bestimmten Griff nennt. */
export const NAME_OVERRIDES: Record<string, string> = {
  'Wide-Grip_Lat_Pulldown': 'Lat Pulldown',
  Cable_Rope_Overhead_Triceps_Extension: 'Cable Overhead Triceps Extension',
  Standing_Biceps_Cable_Curl: 'Cable Curl',
}

/** Frühere eigenständige Varianten → zusammengeführte Übung und Griff (für die Migration gespeicherter Daten). */
export const MERGED_IDS: Record<string, { id: string; grip: string }> = {
  'V-Bar_Pulldown': { id: 'Wide-Grip_Lat_Pulldown', grip: 'v' },
  'Close-Grip_Front_Lat_Pulldown': { id: 'Wide-Grip_Lat_Pulldown', grip: 'bar-narrow' },
  Underhand_Cable_Pulldowns: { id: 'Wide-Grip_Lat_Pulldown', grip: 'bar-underhand' },
  'Triceps_Pushdown_-_Rope_Attachment': { id: 'Triceps_Pushdown', grip: 'rope' },
  'Triceps_Pushdown_-_V-Bar_Attachment': { id: 'Triceps_Pushdown', grip: 'v' },
  Reverse_Grip_Triceps_Pushdown: { id: 'Triceps_Pushdown', grip: 'bar-underhand' },
  Triceps_Overhead_Extension_with_Rope: { id: 'Cable_Rope_Overhead_Triceps_Extension', grip: 'rope' },
  'Cable_Hammer_Curls_-_Rope_Attachment': { id: 'Standing_Biceps_Cable_Curl', grip: 'rope' },
  'Standing_One-Arm_Cable_Curl': { id: 'Standing_Biceps_Cable_Curl', grip: 'single' },
  'Rope_Straight-Arm_Pulldown': { id: 'Straight-Arm_Pulldown', grip: 'rope' },
}

/** Stellt einen Eintrag einer zusammengeführten Variante auf die neue Übung mit Griff um. */
export function migrateMergedEntry<T extends { exerciseId: string; grip?: string }>(e: T): T {
  const m = MERGED_IDS[e.exerciseId]
  return m ? { ...e, exerciseId: m.id, grip: e.grip ?? m.grip } : e
}

/** Griffe einer Übung (leer: kein Griff wählbar). */
export const gripsOf = (exerciseId: string) => EXERCISE_GRIPS[exerciseId] ?? []

export const gripLabel = (grip: string | undefined) => (grip ? GRIPS[grip] : undefined)

/** Suchtext einer Übung: Name, wählbare Griffe und die Namen der früheren Varianten. */
export function searchText(e: { id: string; name: string }) {
  const merged = Object.entries(MERGED_IDS)
    .filter(([, m]) => m.id === e.id)
    .map(([old]) => old)
  return [e.name, ...gripsOf(e.id).map((g) => GRIPS[g]), ...merged].join(' ')
}
