import { t } from './i18n'
import type { BarId, Exercise, ExercisePrefs, SetEntry, WeightUnit } from './types'
import type { WarmupMethod, WarmupStep } from './settings'
import { useStore } from './store'
import { fmtNum, LBS_PER_KG, round1, uid } from './utils'

// Gewichte werden immer in kg gespeichert; die Einheit betrifft nur Anzeige und Eingabe.
export function toUnit(kg: number, unit: WeightUnit): number
export function toUnit(kg: number | null | undefined, unit: WeightUnit): number | null
export function toUnit(kg: number | null | undefined, unit: WeightUnit) {
  // Umgerechnete Werte auf eine Nachkommastelle («176.4» statt «176.37»).
  return kg == null ? null : unit === 'lbs' ? round1(kg * LBS_PER_KG) : kg
}

/** Gewicht für die Anzeige: in die Einheit umgerechnet, auf eine Nachkommastelle, mit Einheit. */
export const fmtWeight = (kg: number, unit: WeightUnit) => `${fmtNum(round1(toUnit(kg, unit)))} ${unit}`

export const fromUnit = (value: number | null, unit: WeightUnit) =>
  value == null ? null : unit === 'lbs' ? value / LBS_PER_KG : value

export interface BarType {
  id: BarId
  label: string
  kg: number
  lbs: number
}

export const BAR_TYPES: BarType[] = [
  { id: 'olympic', label: t('Olympische Bar'), kg: 20, lbs: 45 },
  { id: 'women', label: t('Damen-Bar'), kg: 15, lbs: 35 },
  { id: 'ez', label: t('SZ-Stange'), kg: 10, lbs: 25 },
  { id: 'trap', label: t('Trap Bar'), kg: 25, lbs: 55 },
  { id: 'none', label: t('Keine Stange'), kg: 0, lbs: 0 },
]

/** Übungen, bei denen eine Stange gewählt werden kann: Langhantel, SZ-Stange und Trap Bar. */
export const usesBar = (exercise: Exercise | undefined) =>
  exercise?.equipment === 'barbell' || exercise?.equipment === 'e-z curl bar' || /\btrap bar\b/i.test(exercise?.name ?? '')

const defaultBar = (equipment: string | null | undefined): BarId =>
  equipment === 'barbell' ? useStore.getState().settings.bar : equipment === 'e-z curl bar' ? 'ez' : 'none'

interface ResolvedPrefs {
  unit: WeightUnit
  bar: BarType
  stickyNote: string
}

/** Präferenzen einer Übung; sonst Einheit aus den Einstellungen und Stange je nach Equipment. */
export function resolvePrefs(exercise: Exercise | undefined, prefs: ExercisePrefs | undefined): ResolvedPrefs {
  const barId = prefs?.bar ?? defaultBar(exercise?.equipment)
  return {
    unit: prefs?.unit ?? useStore.getState().settings.unit,
    bar: BAR_TYPES.find((b) => b.id === barId) ?? BAR_TYPES[BAR_TYPES.length - 1],
    stickyNote: prefs?.stickyNote ?? '',
  }
}

export const barWeight = (bar: BarType, unit: WeightUnit) => (unit === 'kg' ? bar.kg : bar.lbs)

const PLATES: Record<WeightUnit, number[]> = {
  kg: [25, 20, 15, 10, 5, 2.5, 1.25],
  lbs: [45, 35, 25, 10, 5, 2.5],
}

interface PlateResult {
  /** Scheiben pro Seite, schwerste zuerst. */
  perSide: number[]
  /** Gewicht (gesamt), das sich mit den Scheiben nicht abbilden lässt. */
  remainder: number
}

/** Berechnet die Scheiben pro Seite (Gewicht in der Anzeigeeinheit). null, wenn leichter als die Stange. */
export function calcPlates(total: number, bar: BarType, unit: WeightUnit): PlateResult | null {
  const barW = barWeight(bar, unit)
  if (total < barW) return null
  let side = (total - barW) / 2
  const perSide: number[] = []
  for (const p of PLATES[unit]) {
    while (side >= p - 1e-6) {
      perSide.push(p)
      side -= p
    }
  }
  return { perSide, remainder: Math.round(side * 2 * 100) / 100 }
}

const steps = (...xs: [number, number][]): WarmupStep[] => xs.map(([pct, reps]) => ({ pct, reps }))

/** Varianten, die das Übungsmenü für die gewählte Methode anbietet. */
export function warmupSchemes(method: WarmupMethod, custom: WarmupStep[]): WarmupStep[][] {
  switch (method) {
    case 'standard':
      return [steps([60, 5]), steps([50, 8], [75, 4]), steps([40, 10], [60, 6], [80, 3])]
    case 'strength':
      return [steps([40, 5], [60, 3], [75, 2], [90, 1])]
    case 'bar':
      return [steps([0, 10], [50, 5], [70, 3], [85, 2])]
    case 'custom':
      return [custom]
  }
}

/** Erzeugt Aufwärm-Sets relativ zum Arbeitsgewicht (kg), gerundet auf 2.5 kg bzw. 5 lbs. */
export function warmupSets(workingKg: number | null, scheme: WarmupStep[], unit: WeightUnit, bar: BarType): SetEntry[] {
  const step = unit === 'kg' ? 2.5 : 5
  // «Leere Stange» entfällt bei Übungen ohne Stange.
  return scheme
    .filter((s) => s.pct > 0 || barWeight(bar, unit) > 0)
    .map(({ pct, reps }) => {
      let weight: number | null = null
      if (pct === 0) weight = fromUnit(barWeight(bar, unit), unit)
      else if (workingKg) {
        const rounded = Math.max(Math.round(toUnit((workingKg * pct) / 100, unit) / step) * step, barWeight(bar, unit))
        weight = rounded > 0 ? fromUnit(rounded, unit) : null
      }
      return { id: uid(), type: 'warmup', weight, reps, done: false }
    })
}
