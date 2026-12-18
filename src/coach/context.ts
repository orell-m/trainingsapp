import { buildExerciseMap, exerciseName } from '../data/exercises'
import {
  dayStart,
  groupsIn,
  lastWeeks,
  setsOf,
  setsPerGroupByWeek,
  weekStart,
  workoutsPerWeek,
} from '../profileStats'
import {
  e1rm,
  exerciseRecords,
  exerciseRepRecords,
  exerciseRepSessions,
  exerciseSessions,
  exerciseTimeRecords,
  exerciseTimeSessions,
} from '../stats'
import { currentGoal, fmtSpan, goalDetail, goalTitle, pastGoals } from '../goals'
import type { Settings } from '../settings'
import type { Exercise, ExerciseEntry, Folder, Goal, SetEntry, Template, Workout } from '../types'
import { durationMinutes, fmtNum, fmtSeconds, fmtSets, fmtSetShort, isWorkSet, round1 } from '../utils'

/** Teil des Stores, den die Übersicht braucht. */
export interface CoachData {
  templates: Template[]
  folders: Folder[]
  goals: Goal[]
  workouts: Workout[]
  customExercises: Exercise[]
  /** Persönliche Angaben aus den Einstellungen (fehlt z. B. in Tests). */
  settings?: Pick<Settings, 'phase' | 'bodyWeight' | 'bodyWeightAt' | 'height' | 'birthYear'>
}

/** Betrachtete Wochen für Trainings und Wochenstatistik. */
const WEEKS = 8
/** Anzahl Übungen mit Bestleistungen. */
const TOP_EXERCISES = 15
/** Obergrenze der Übersicht in Zeichen (grob 15'000 Tokens bei deutschem Text und vielen Zahlen). */
const MAX_CHARS = 40_000
/** Längere Notizen werden gekürzt. */
const NOTE_MAX = 240

const WEEKDAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const dateLong = new Intl.DateTimeFormat('de-CH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
export const dateShort = new Intl.DateTimeFormat('de-CH', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
export const dateFull = new Intl.DateTimeFormat('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric' })
const dateDay = new Intl.DateTimeFormat('de-CH', { day: '2-digit', month: '2-digit' })

const clip = (s: string) => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > NOTE_MAX ? `${t.slice(0, NOTE_MAX)}…` : t
}

/** Arbeits-Sets einer Übung: ohne Aufwärm-Sets und Ausreisser. */
const workSets = (e: ExerciseEntry) => e.sets.filter(isWorkSet)

const hasData = (s: SetEntry) => (s.weight ?? 0) > 0 || (s.reps ?? 0) > 0 || (s.seconds ?? 0) > 0

/**
 * Detailstufe für ältere Trainings (jeweils «ab»: wie genau, davor: gröber):
 * 0 = alle Sets ausgeschrieben, 1 = älter als 4 Wochen als Zusammenfassung, 2 = älter als 2 Wochen
 * als Zusammenfassung, 3 = älter als 2 Wochen nur noch eine Kurzzeile, 4 = zusätzlich ohne Notizen
 * und auch die letzten zwei Wochen als Zusammenfassung.
 */
type Tier = 0 | 1 | 2 | 3 | 4
type Mode = 'full' | 'short' | 'min'

/** Aktuelles und frühere Trainingsziele mit Zeitraum. */
function goalsSection(data: CoachData, now: number): string[] {
  const out = ['## Trainingsziel']
  const line = (g: Goal) => {
    const detail = goalDetail(g)
    return `${goalTitle(g)}${detail ? ` – ${detail}` : ''}${g.note ? ` (Notiz: ${clip(g.note)})` : ''}`
  }
  const cur = currentGoal(data.goals)
  out.push(cur ? `Aktuell: ${line(cur)}, seit ${dateFull.format(cur.startedAt)} (${fmtSpan(cur.startedAt, now)}).` : 'Aktuell: kein Ziel festgelegt.')
  const past = pastGoals(data.goals).slice(0, 8)
  if (past.length) {
    out.push('Frühere Ziele (neuestes zuerst):')
    for (const g of past) out.push(`- ${line(g)}: ${dateFull.format(g.startedAt)} bis ${dateFull.format(g.endedAt!)} (${fmtSpan(g.startedAt, g.endedAt!)})`)
  }
  return out
}

function routinesSection(data: CoachData, name: (id: string) => string): string[] {
  const out = ['## Routinen']
  const line = (t: Template) => {
    const ex = t.exercises
      .map((e) => {
        const sets = e.sets.filter((s) => s.type !== 'warmup')
        const planned = sets.filter(hasData).map((s) => fmtSetShort(s, 'kg'))
        return `${name(e.exerciseId)} ${sets.length}×${planned.length ? ` (${planned.join(', ')})` : ''}`
      })
      .join('; ')
    return `- **${t.name}**: ${ex || 'keine Übungen'}`
  }
  const folders = [...data.folders].sort((a, b) => Number(!!b.active) - Number(!!a.active) || a.createdAt - b.createdAt)
  for (const f of folders) {
    out.push(`### Ordner «${f.name}»${f.active ? ' (aktiv, aktuell verwendet)' : ''}`)
    const list = data.templates.filter((t) => t.folderId === f.id)
    out.push(...(list.length ? list.map(line) : ['- (keine Routinen)']))
    const plan = f.schedule?.map((id, i) => `${WEEKDAYS_SHORT[i]} ${list.find((t) => t.id === id)?.name ?? 'Ruhetag'}`)
    if (plan && list.some((t) => f.schedule?.includes(t.id))) out.push(`- Wochenplan: ${plan.join(', ')}`)
  }
  const loose = data.templates.filter((t) => !t.folderId || !data.folders.some((f) => f.id === t.folderId))
  if (loose.length) {
    out.push('### Ohne Ordner', ...loose.map(line))
  }
  if (!data.templates.length) out.push('- (keine Routinen)')
  return out
}

/** Dauer, (Ort,) RPE, Bewertung und Energie als Klammerzusatz, z. B. « (62 min, RPE 8/10)»; leer ohne Angaben. */
export function workoutMeta(w: Workout, withLocation = false): string {
  const meta: string[] = []
  const minutes = durationMinutes(w)
  if (minutes != null) meta.push(`${Math.round(minutes)} min`)
  if (withLocation && w.location) meta.push(w.location)
  if (w.review?.rpe != null) meta.push(`RPE ${fmtNum(w.review.rpe)}/10`)
  if (w.review?.rating != null) meta.push(`Bewertung ${w.review.rating}/5`)
  if (w.review?.energy != null) meta.push(`Energie ${w.review.energy}/5`)
  return meta.length ? ` (${meta.join(', ')})` : ''
}

function workoutLine(w: Workout, name: (id: string) => string, mode: Mode): string[] {
  const meta = workoutMeta(w)
  const head = `### ${dateShort.format(w.startedAt)} – ${w.name}${meta}`

  const exercises = w.exercises.map((e) => ({ e, sets: workSets(e) })).filter((x) => x.sets.length)
  if (mode === 'min') {
    const n = exercises.reduce((sum, x) => sum + x.sets.length, 0)
    return [`- ${dateDay.format(w.startedAt)} ${w.name}${meta}: ${exercises.length} Übungen, ${n} Sätze`]
  }
  if (mode !== 'full') {
    // Zusammenfassung in einer Zeile: Übung, Anzahl Sätze, schwerster Satz.
    const items = exercises.map(({ e, sets }) => {
      const heaviest = sets.reduce((a, b) => ((b.weight ?? 0) > (a.weight ?? 0) ? b : a))
      return `${name(e.exerciseId)} ${sets.length}× (max ${fmtSetShort(heaviest, 'kg')})`
    })
    return [`- ${dateDay.format(w.startedAt)} ${w.name}${meta}: ${items.join('; ')}`]
  }
  const out = [head]
  if (w.note?.trim()) out.push(`Notiz: ${clip(w.note)}`)
  if (w.review?.note?.trim()) out.push(`Rückmeldung: ${clip(w.review.note)}`)
  for (const { e, sets } of exercises) {
    const note = e.note?.trim() ? ` – Notiz: ${clip(e.note)}` : ''
    out.push(`- ${name(e.exerciseId)}: ${sets.map((s) => fmtSetShort(s, 'kg')).join(', ')}${note}`)
  }
  return out
}

function weeklySection(data: CoachData, exMap: Map<string, Exercise>, weeks: number[]): string[] {
  const perWeek = workoutsPerWeek(data.workouts, weeks)
  const sets = setsPerGroupByWeek(data.workouts, exMap, weeks)
  const groups = groupsIn(sets.values()).filter((g) => weeks.some((w) => setsOf(sets.get(w), g) > 0))
  const out = [
    '## Pro Woche (Wochen beginnen am Montag, die letzte Zeile ist die laufende Woche)',
    'Sätze pro Muskelgruppe: Hauptmuskel zählt voll, stark beteiligte Nebenmuskeln halb, leicht beteiligte (von Hand geprüft) zu einem Viertel, sonst nicht; Aufwärmsätze zählen nicht. Pro Training zählen pro Muskelgruppe die ersten 10 Sätze voll, weitere halb.',
    '',
    `| Woche ab | Trainings | ${groups.join(' | ')} |`,
    `|---|---|${groups.map(() => '---').join('|')}|`,
  ]
  weeks.forEach((w, i) => {
    out.push(`| ${dateDay.format(w)} | ${perWeek[i]} | ${groups.map((g) => fmtSets(setsOf(sets.get(w), g))).join(' | ')} |`)
  })
  return out
}

/** Bestleistungen einer Übung als Text (Gewicht, Körpergewicht oder Zeit); null ohne zählende Sätze. */
export function recordText(workouts: Workout[], id: string): string | null {
  const sessions = exerciseSessions(workouts, id)
  if (sessions.length) {
    const r = exerciseRecords(sessions)
    const b = r.bestE1rm!
    const m = r.maxWeight!
    return `geschätztes 1RM ${fmtNum(round1(e1rm(b.weight, b.reps)))} kg (${fmtNum(b.weight)}×${b.reps}, ${dateFull.format(b.date)}); Höchstgewicht ${fmtNum(m.weight)} kg×${m.reps}`
  }
  const reps = exerciseRepSessions(workouts, id)
  if (reps.length) return `Körpergewicht, meiste Wiederholungen in einem Satz: ${exerciseRepRecords(reps).mostReps!.reps}`
  const time = exerciseTimeSessions(workouts, id)
  if (time.length) return `Zeitübung, längster Satz: ${fmtSeconds(exerciseTimeRecords(time).longest!.seconds)}`
  return null
}

/** Anzahl Trainings pro Übung (nur Trainings mit mindestens einem zählenden Satz). */
export function exerciseCounts(workouts: Workout[]): Map<string, number> {
  const count = new Map<string, number>()
  for (const w of workouts) {
    for (const e of w.exercises) if (workSets(e).length) count.set(e.exerciseId, (count.get(e.exerciseId) ?? 0) + 1)
  }
  return count
}

/** Alle Übungen (Bibliothek und eigene) nach ID. */
export const exerciseMapOf = (data: Pick<CoachData, 'customExercises'>) => buildExerciseMap(data.customExercises)

function recordsSection(data: CoachData, name: (id: string) => string): string[] {
  const top = [...exerciseCounts(data.workouts)].sort((a, b) => b[1] - a[1]).slice(0, TOP_EXERCISES)
  const out = [`## Bestleistungen der ${TOP_EXERCISES} häufigsten Übungen (alle Trainings)`]
  for (const [id, n] of top) {
    const text = recordText(data.workouts, id)
    if (text) out.push(`- ${name(id)} (${n} Trainings): ${text}`)
  }
  if (out.length === 1) out.push('- (noch keine Daten)')
  return out
}

const PHASE_TEXT = {
  bulk: 'Aufbau (Bulk, Kalorienüberschuss)',
  leanbulk: 'leichter Aufbau (Lean Bulk, kleiner Kalorienüberschuss)',
  maintain: 'Erhalt (etwa ausgeglichene Kalorien)',
  cut: 'Diät (Cut, Kaloriendefizit)',
} as const

/** Persönliche Angaben aus den Einstellungen; unplausible Werte (z. B. halb getippt) werden weggelassen. */
function personSection(data: CoachData, now: number): string[] {
  const s = data.settings
  const out = ['## Person']
  const year = new Date(now).getFullYear()
  const ok = (v: number | null | undefined, min: number, max: number): v is number => v != null && v >= min && v <= max
  if (s?.phase) out.push(`- Ernährungsphase: ${PHASE_TEXT[s.phase]}`)
  if (ok(s?.bodyWeight, 20, 400))
    out.push(`- Körpergewicht: ${fmtNum(round1(s.bodyWeight))} kg${s.bodyWeightAt ? ` (eingetragen am ${dateFull.format(s.bodyWeightAt)})` : ''}`)
  if (ok(s?.height, 100, 250)) out.push(`- Grösse: ${fmtNum(s.height)} cm`)
  if (ok(s?.birthYear, 1900, year)) out.push(`- Alter: etwa ${year - s.birthYear} Jahre (Jahrgang ${s.birthYear})`)
  if (out.length === 1) out.push('- (keine Angaben)')
  return out
}

/** Teile der Übersicht, die für alle Detailstufen gleich sind (nur einmal berechnet). */
interface Fixed {
  name: (id: string) => string
  weeks: number[]
  head: string[]
  tail: string[]
}

function build(data: CoachData, now: number, fixed: Fixed, tier: Tier, omitBefore = 0): string {
  const { name, weeks } = fixed
  const lines = [...fixed.head]
  const recent = data.workouts.filter((w) => w.startedAt >= weeks[0]).sort((a, b) => a.startedAt - b.startedAt)
  const shown = recent.filter((w) => w.startedAt >= omitBefore)
  if (!recent.length) lines.push('- (keine Trainings in diesem Zeitraum)')
  if (shown.length < recent.length) lines.push(`- (${recent.length - shown.length} ältere Trainings weggelassen, siehe Wochenstatistik)`)
  const lastTwo = weeks[weeks.length - 2]
  for (const w of shown) {
    const recentEnough = w.startedAt >= lastTwo
    const mode: Mode =
      tier === 0 || (tier === 1 && w.startedAt >= weekStart(dayStart(now, 28))) || (tier <= 3 && tier >= 2 && recentEnough)
        ? 'full'
        : tier === 4 && recentEnough
          ? 'short'
          : tier >= 3
            ? 'min'
            : 'short'
    const text = workoutLine(w, name, mode)
    lines.push(...(tier === 4 ? text.filter((l) => !l.startsWith('Notiz') && !l.startsWith('Rückmeldung')) : text))
  }
  lines.push(...fixed.tail)
  return lines.join('\n')
}

/**
 * Kompakte Übersicht über Routinen, Trainings, Wochenstatistik und Bestleistungen als Markdown-Text.
 * Wird der Text zu lang, werden ältere Wochen stufenweise stärker zusammengefasst.
 */
export function buildCoachContext(data: CoachData, now: number = Date.now()): string {
  const exMap = exerciseMapOf(data)
  const name = (id: string) => exerciseName(exMap, id)
  const weeks = lastWeeks(now, WEEKS)
  const fixed: Fixed = {
    name,
    weeks,
    head: [
      `# Trainingsdaten des Nutzers (Stand: ${dateLong.format(now)})`,
      'Alle Gewichte sind in kg. Sätze stehen als Gewicht×Wiederholungen, bei Körpergewicht nur als Wiederholungen, bei Zeitübungen als Dauer. (F) = bis zum Versagen, (D) = Dropsatz. Aufwärmsätze und als Ausreisser markierte Sätze sind weggelassen. Das geschätzte 1RM berechnet sich nach Epley.',
      '',
      ...personSection(data, now),
      '',
      ...goalsSection(data, now),
      '',
      ...routinesSection(data, name),
      '',
      `## Trainings der letzten ${WEEKS} Wochen (ältestes zuerst)`,
    ],
    tail: ['', ...weeklySection(data, exMap, weeks), '', ...recordsSection(data, name)],
  }
  let text = ''
  for (const tier of [0, 1, 2, 3, 4] as const) {
    text = build(data, now, fixed, tier)
    if (text.length <= MAX_CHARS) return text
  }
  // Immer noch zu lang: älteste Wochen der Trainingsliste weglassen (die Wochenstatistik bleibt).
  for (const from of weeks.slice(1)) {
    text = build(data, now, fixed, 4, from)
    if (text.length <= MAX_CHARS) return text
  }
  return text
}
