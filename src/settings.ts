import type { WeightUnit } from './types'

// Bewusst ohne Importe aus dem Store: Sprache und Farbschema werden schon beim Start gelesen.

export type Theme = 'system' | 'light' | 'dark'
export type Language = 'de' | 'en'
export type BarSetting = 'olympic' | 'women'
export type WarmupMethod = 'standard' | 'strength' | 'bar' | 'custom'
export type TimerSound = 'beeps' | 'gong' | 'bell' | 'alarm' | 'off'
/** Ernährungsphase für den Coach: Aufbau, leichter Aufbau, Erhalt oder Diät. */
export type DietPhase = 'bulk' | 'leanbulk' | 'maintain' | 'cut'
export const DIET_PHASES: readonly DietPhase[] = ['bulk', 'leanbulk', 'maintain', 'cut']

/** Ein Aufwärmsatz: Anteil vom Arbeitsgewicht in Prozent (0: leere Stange) und Wiederholungen. */
export interface WarmupStep {
  pct: number
  reps: number
}

export interface Settings {
  theme: Theme
  language: Language
  /** Gewichtseinheit, wenn weder Training noch Übung eine eigene haben. */
  unit: WeightUnit
  /** Stange für Langhantelübungen ohne eigene Einstellung (20 oder 15 kg). */
  bar: BarSetting
  warmupMethod: WarmupMethod
  customWarmup: WarmupStep[]
  sound: TimerSound
  /** 0–1. */
  volume: number
  vibrate: boolean
  /** Signal auch im Stumm-Modus (iPhone) hörbar; fremde Musik hält dafür an. */
  ringInSilent: boolean
  /** Wie oft das Signal gespielt wird. */
  repeat: 1 | 2 | 3
  /** Coach erstellt am Sonntag um 9 Uhr (bzw. beim nächsten Öffnen der App) einen Wochenrückblick. */
  weeklyReview: boolean
  /** Persönliche Daten für den Coach; null = keine Angabe. */
  phase: DietPhase | null
  /** Körpergewicht in kg und wann es eingetragen wurde. */
  bodyWeight: number | null
  bodyWeightAt: number | null
  /** Grösse in cm. */
  height: number | null
  /** Geburtsjahr (daraus das ungefähre Alter, damit die Angabe nicht veraltet). */
  birthYear: number | null
}

export const MAX_WARMUP_STEPS = 6

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  language: 'de',
  unit: 'kg',
  bar: 'olympic',
  warmupMethod: 'standard',
  customWarmup: [
    { pct: 50, reps: 8 },
    { pct: 70, reps: 5 },
    { pct: 85, reps: 2 },
  ],
  sound: 'beeps',
  volume: 0.5,
  vibrate: true,
  ringInSilent: true,
  repeat: 1,
  weeklyReview: true,
  phase: null,
  bodyWeight: null,
  bodyWeightAt: null,
  height: null,
  birthYear: null,
}

const oneOf = <T extends string>(x: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(x as T) ? (x as T) : fallback

/** Zahl im Bereich [min, max], sonst null. */
const numIn = (x: unknown, min: number, max: number): number | null =>
  typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max ? x : null

const isStep = (x: unknown): x is WarmupStep => {
  const s = x as Partial<WarmupStep> | null
  return (
    typeof s?.pct === 'number' && s.pct >= 0 && s.pct <= 100 && typeof s.reps === 'number' && s.reps >= 1 && s.reps <= 50
  )
}

/** Prüft gespeicherte oder importierte Einstellungen; Fehlendes oder Ungültiges wird zum Standard. */
export function parseSettings(raw: unknown): Settings {
  const s = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof Settings, unknown>>
  const d = DEFAULT_SETTINGS
  const steps = Array.isArray(s.customWarmup) ? s.customWarmup.filter(isStep).slice(0, MAX_WARMUP_STEPS) : []
  return {
    theme: oneOf(s.theme, ['system', 'light', 'dark'], d.theme),
    language: oneOf(s.language, ['de', 'en'], d.language),
    unit: oneOf(s.unit, ['kg', 'lbs'], d.unit),
    bar: oneOf(s.bar, ['olympic', 'women'], d.bar),
    warmupMethod: oneOf(s.warmupMethod, ['standard', 'strength', 'bar', 'custom'], d.warmupMethod),
    customWarmup: steps.length ? steps : d.customWarmup,
    sound: oneOf(s.sound, ['beeps', 'gong', 'bell', 'alarm', 'off'], d.sound),
    volume: typeof s.volume === 'number' && s.volume >= 0 && s.volume <= 1 ? s.volume : d.volume,
    vibrate: typeof s.vibrate === 'boolean' ? s.vibrate : d.vibrate,
    ringInSilent: typeof s.ringInSilent === 'boolean' ? s.ringInSilent : d.ringInSilent,
    repeat: s.repeat === 2 || s.repeat === 3 ? s.repeat : d.repeat,
    weeklyReview: typeof s.weeklyReview === 'boolean' ? s.weeklyReview : d.weeklyReview,
    phase: DIET_PHASES.includes(s.phase as DietPhase) ? (s.phase as DietPhase) : null,
    bodyWeight: numIn(s.bodyWeight, 20, 400),
    bodyWeightAt: numIn(s.bodyWeightAt, 0, Number.MAX_SAFE_INTEGER),
    height: numIn(s.height, 100, 250),
    birthYear: numIn(s.birthYear, 1900, 2100),
  }
}

/** Liest die Einstellungen direkt aus dem Speicher des Stores (bevor dieser geladen ist). */
export function readStoredSettings(): Settings {
  try {
    return parseSettings(JSON.parse(localStorage.getItem('trainingsapp') ?? 'null')?.state?.settings)
  } catch {
    return DEFAULT_SETTINGS
  }
}
