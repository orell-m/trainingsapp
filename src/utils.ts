import { t } from './i18n'
import { useEffect, useState } from 'react'
import type { ExerciseEntry, SetEntry, Workout, WeightUnit } from './types'

/** Gewichte werden immer in kg gespeichert; lbs nur für Anzeige und Eingabe. */
export const LBS_PER_KG = 2.20462

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10)

const pad = (n: number) => String(n).padStart(2, '0')

/** Heutiges Datum in Ortszeit als JJJJ-MM-TT, z. B. für Dateinamen (toISOString wäre UTC). */
export const localDateStamp = (ms = Date.now()) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Bietet einen Text als Datei zum Herunterladen an. */
export function download(content: string, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const fmtNum = (n: number | null | undefined) =>
  n == null ? '' : String(Math.round(n * 100) / 100)

export const round1 = (n: number) => Math.round(n * 10) / 10

export const DAY_MS = 86_400_000

/** Bewertung als fünf Sterne: «★★★☆☆». */
export const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n)

/** Zahlen werden in allen Sprachen mit Punkt als Dezimalzeichen angezeigt (7.5). */
const NUMBER_LOCALE = 'en-GB'

const setsFormat = new Intl.NumberFormat(NUMBER_LOCALE, { maximumFractionDigits: 1 })

/** Satzzahl mit höchstens einer Nachkommastelle und Punkt: 7.5 bzw. 8. */
export const fmtSets = (n: number) => setsFormat.format(round1(n))

const fixed1Format = new Intl.NumberFormat(NUMBER_LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const signedFormat = new Intl.NumberFormat(NUMBER_LOCALE, {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: 'always',
})

/** Immer genau eine Nachkommastelle: 3.0. */
export const fmtFixed1 = (n: number) => fixed1Format.format(n)

/** Veränderung als Prozent mit Vorzeichen: 0.024 → «+2.4 %». */
export const fmtPercent = (ratio: number) => `${signedFormat.format(ratio * 100)}\u00a0%`

/** Differenz mit Vorzeichen und einer Nachkommastelle: «+0.4». */
export const fmtDelta = (n: number) => signedFormat.format(n)

export function fmtDuration(totalSeconds: number) {
  const s = Math.max(0, Math.round(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = s % 60
  return h ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`
}

/** Dauer eines Zeit-Satzes: "45 s" oder "1:15 min". */
export const fmtSeconds = (sec: number) =>
  sec < 60 ? `${fmtNum(sec)} s` : `${Math.floor(sec / 60)}:${pad(Math.round(sec % 60))} min`

export const fmtRest = (sec: number) => (sec <= 0 ? t('Aus') : `${Math.floor(sec / 60)}:${pad(sec % 60)}`)

export const REST_OPTIONS = [0, 30, 45, 60, 75, 90, 105, 120, 150, 180, 240, 300]

export const TYPE_SUFFIX = { normal: '', warmup: ' (W)', failure: ' (F)', drop: ' (D)' } as const

/** Kurzform für die Spalte «Vorherige»: «76.5×10», ohne Einheit (steht in der Spaltenüberschrift). */
export function fmtSetShort(s: SetEntry, unit: WeightUnit = 'kg') {
  if (s.seconds != null) return `${fmtSeconds(s.seconds)}${TYPE_SUFFIX[s.type]}`
  const w = s.weight != null ? `${fmtNum(unit === 'lbs' ? round1(s.weight * LBS_PER_KG) : s.weight)}×` : ''
  return `${w}${s.reps ?? '–'}${TYPE_SUFFIX[s.type]}`
}

/** Beschriftung des Set-Badges: Normale Sets werden durchnummeriert, Spezial-Sets mit Buchstabe. */
export function setBadge(sets: SetEntry[], index: number) {
  const s = sets[index]
  if (s.type === 'warmup') return { label: 'W', cls: 'warmup' }
  if (s.type === 'failure') return { label: 'F', cls: 'failure' }
  if (s.type === 'drop') return { label: 'D', cls: 'drop' }
  const n = sets.slice(0, index + 1).filter((x) => x.type === 'normal').length
  return { label: String(n), cls: '' }
}

/**
 * Ordnet jedem Set das passende Set der letzten Ausführung zu: Aufwärm-Sets den Aufwärm-Sets,
 * Arbeits-Sets (normal, Versagen, Drop) den Arbeits-Sets, jeweils in ihrer Reihenfolge.
 * So landet z. B. ein Aufwärmgewicht vom letzten Mal nie beim ersten Arbeits-Set.
 */
export function matchPrevious(sets: SetEntry[], previous: SetEntry[] | null): (SetEntry | undefined)[] {
  if (!previous) return sets.map(() => undefined)
  const isWarmup = (s: SetEntry) => s.type === 'warmup'
  const prevWarmup = previous.filter(isWarmup)
  const prevWork = previous.filter((s) => !isWarmup(s))
  let w = 0
  let k = 0
  return sets.map((s) => (isWarmup(s) ? prevWarmup[w++] : prevWork[k++]))
}

/** Arbeitssatz: zählt für Statistik, Rekorde und Profil (kein Aufwärmen, kein Ausreisser). */
export const isWorkSet = (s: SetEntry) => s.type !== 'warmup' && !s.outlier

/** Pause nach Set `index`: 0 zwischen zwei Aufwärmsets, sonst die Ruhezeit der Übung. */
export const restAfter = (sets: SetEntry[], index: number, restSeconds: number) =>
  sets[index]?.type === 'warmup' && sets[index + 1]?.type === 'warmup' ? 0 : restSeconds

/** Anzahl Sätze ohne Aufwärmsätze, z. B. "3" oder "3 (+ 1 Warm-up)". */
export const setsLabel = (sets: SetEntry[]) => {
  const warm = sets.filter((s) => s.type === 'warmup').length
  const n = sets.length - warm
  return warm > 0 ? `${n} (${t('+ {n} Warm-up', { n: warm })})` : String(n)
}

/** Nur die abgehakten Sets; nur diese werden beim Speichern eines Trainings übernommen. */
export const doneOnly = (exercises: ExerciseEntry[]) =>
  exercises.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) }))

/** Dauer eines abgeschlossenen Trainings in Minuten (ungerundet); null, solange es läuft. */
export const durationMinutes = (w: Pick<Workout, 'startedAt' | 'finishedAt'>) =>
  w.finishedAt == null ? null : (w.finishedAt - w.startedAt) / 60000

export const volume = (exercises: ExerciseEntry[]) =>
  exercises.reduce(
    (sum, e) => sum + e.sets.reduce((s, x) => s + (x.outlier ? 0 : (x.weight ?? 0) * (x.reps ?? 0)), 0),
    0,
  )

/** Trainingslast = RPE × Dauer in Minuten. Wird nicht gespeichert, sondern bei Bedarf berechnet. */
export function trainingLoad(w: Pick<Workout, 'startedAt' | 'finishedAt' | 'review'>): number | null {
  const rpe = w.review?.rpe
  const minutes = durationMinutes(w)
  if (rpe == null || minutes == null) return null
  return Math.round(rpe * minutes)
}

/**
 * Aktuelle Zeit, alle `intervalMs` aufgefrischt (null: steht). Ändert sich das Intervall oder `key`
 * (z. B. eine neue Pause), stimmt die Zeit schon im ersten gezeichneten Bild.
 */
export function useNow(intervalMs: number | null, key?: unknown) {
  const [state, setState] = useState(() => ({ now: Date.now(), intervalMs, key }))
  // Während des Renderns nachführen; ein Effekt käme erst nach dem ersten Bild.
  // oxlint-disable-next-line react/purity
  if (state.intervalMs !== intervalMs || state.key !== key) setState({ now: Date.now(), intervalMs, key })
  useEffect(() => {
    if (intervalMs == null) return
    const tick = () => setState((s) => ({ ...s, now: Date.now() }))
    const id = setInterval(tick, intervalMs)
    // Im Hintergrund stehen Intervalle still: beim Zurückkehren sofort auffrischen.
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
    // Mit `key` beginnt auch das Intervall neu, damit Leiste und Trennlinie im selben Takt zählen.
  }, [intervalMs, key])
  return state.now
}
