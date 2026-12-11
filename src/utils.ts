import { useEffect, useState } from 'react'
import type { ExerciseEntry, SetEntry, Workout, WeightUnit } from './types'

/** Gewichte werden immer in kg gespeichert; lbs nur für Anzeige und Eingabe. */
export const LBS_PER_KG = 2.20462

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10)

const pad = (n: number) => String(n).padStart(2, '0')

export const fmtNum = (n: number | null | undefined) =>
  n == null ? '' : String(Math.round(n * 100) / 100)

export const round1 = (n: number) => Math.round(n * 10) / 10

export const DAY_MS = 86_400_000

/** Bewertung als fünf Sterne: «★★★☆☆». */
export const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n)

const setsFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })

/** Satzzahl mit höchstens einer Nachkommastelle und Komma: 7,5 bzw. 8. */
export const fmtSets = (n: number) => setsFormat.format(round1(n))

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

export const fmtRest = (sec: number) => (sec <= 0 ? 'Aus' : `${Math.floor(sec / 60)}:${pad(sec % 60)}`)

export const REST_OPTIONS = [0, 30, 45, 60, 75, 90, 105, 120, 150, 180, 240, 300]

export const TYPE_SUFFIX = { normal: '', warmup: ' (W)', failure: ' (F)', drop: ' (D)' } as const

/** Kurzform für die Spalte «Vorherige»: «76.5×10», ohne Einheit (steht in der Spaltenüberschrift). */
export function fmtSetShort(s: SetEntry, unit: WeightUnit = 'kg') {
  if (s.seconds != null) return `${fmtSeconds(s.seconds)}${TYPE_SUFFIX[s.type]}`
  const w = s.weight != null ? `${fmtNum(unit === 'lbs' ? s.weight * LBS_PER_KG : s.weight)}×` : ''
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

export function useNow(intervalMs: number | null) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (intervalMs == null) return
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

// --- Ton am Ende der Pause -------------------------------------------------
// iOS erlaubt Audio nur nach einer Nutzeraktion, daher wird der AudioContext
// beim Abhaken eines Sets "entsperrt".
let audioCtx: AudioContext | null = null

export function unlockAudio() {
  try {
    audioCtx ??= new AudioContext()
    if (audioCtx.state === 'suspended') void audioCtx.resume()
  } catch {
    /* kein Audio verfügbar */
  }
}

export function beep() {
  if (!audioCtx) return
  const ctx = audioCtx
  ;[0, 0.25, 0.5].forEach((offset) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.25, ctx.currentTime + offset)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.18)
    osc.connect(gain).connect(ctx.destination)
    osc.start(ctx.currentTime + offset)
    osc.stop(ctx.currentTime + offset + 0.2)
  })
  navigator.vibrate?.([200, 100, 200])
}
