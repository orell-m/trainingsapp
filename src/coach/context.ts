import { EXERCISES } from '../data/exercises'
import {
  dayStart,
  groupsIn,
  lastWeeks,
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
import type { Exercise, ExerciseEntry, Folder, Goal, SetEntry, Template, Workout } from '../types'
import { fmtNum, fmtSeconds, fmtSetShort } from '../utils'

/** Teil des Stores, den die Übersicht braucht. */
export interface CoachData {
  templates: Template[]
  folders: Folder[]
  goals: Goal[]
  workouts: Workout[]
  customExercises: Exercise[]
}

/** Betrachtete Wochen für Trainings und Wochenstatistik. */
const WEEKS = 8
/** Anzahl Übungen mit Bestleistungen. */
const TOP_EXERCISES = 15
/** Obergrenze der Übersicht in Zeichen (grob 15'000 Tokens bei deutschem Text und vielen Zahlen). */
const MAX_CHARS = 40_000
/** Längere Notizen werden gekürzt. */
const NOTE_MAX = 240

const dateLong = new Intl.DateTimeFormat('de-CH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const dateShort = new Intl.DateTimeFormat('de-CH', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
const dateFull = new Intl.DateTimeFormat('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric' })
const dateDay = new Intl.DateTimeFormat('de-CH', { day: '2-digit', month: '2-digit' })

const round1 = (v: number) => Math.round(v * 10) / 10
const clip = (s: string) => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > NOTE_MAX ? `${t.slice(0, NOTE_MAX)}…` : t
}

/** Arbeits-Sets einer Übung: ohne Aufwärm-Sets und Ausreisser. */
const workSets = (e: ExerciseEntry) => e.sets.filter((s) => s.type !== 'warmup' && !s.outlier)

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
  }
  const loose = data.templates.filter((t) => !t.folderId || !data.folders.some((f) => f.id === t.folderId))
  if (loose.length) {
    out.push('### Ohne Ordner', ...loose.map(line))
  }
  if (!data.templates.length) out.push('- (keine Routinen)')
  return out
}

function workoutLine(w: Workout, name: (id: string) => string, mode: Mode): string[] {
  const parts = [`${dateShort.format(w.startedAt)} – ${w.name}`]
  const meta: string[] = []
  if (w.finishedAt) meta.push(`${Math.round((w.finishedAt - w.startedAt) / 60000)} min`)
  if (w.review?.rpe != null) meta.push(`RPE ${fmtNum(w.review.rpe)}/10`)
  if (w.review?.rating != null) meta.push(`Bewertung ${w.review.rating}/5`)
  if (w.review?.energy != null) meta.push(`Energie ${w.review.energy}/5`)
  const head = `### ${parts[0]}${meta.length ? ` (${meta.join(', ')})` : ''}`

  const exercises = w.exercises.map((e) => ({ e, sets: workSets(e) })).filter((x) => x.sets.length)
  if (mode === 'min') {
    const n = exercises.reduce((sum, x) => sum + x.sets.length, 0)
    return [`- ${dateDay.format(w.startedAt)} ${w.name}${meta.length ? ` (${meta.join(', ')})` : ''}: ${exercises.length} Übungen, ${n} Sätze`]
  }
  if (mode !== 'full') {
    // Zusammenfassung in einer Zeile: Übung, Anzahl Sätze, schwerster Satz.
    const items = exercises.map(({ e, sets }) => {
      const heaviest = sets.reduce((a, b) => ((b.weight ?? 0) > (a.weight ?? 0) ? b : a))
      return `${name(e.exerciseId)} ${sets.length}× (max ${fmtSetShort(heaviest, 'kg')})`
    })
    return [`- ${dateDay.format(w.startedAt)} ${w.name}${meta.length ? ` (${meta.join(', ')})` : ''}: ${items.join('; ')}`]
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
  const groups = groupsIn(sets.values()).filter((g) => weeks.some((w) => (sets.get(w)?.[g] ?? 0) > 0))
  const out = [
    '## Pro Woche (Wochen beginnen am Montag, die letzte Zeile ist die laufende Woche)',
    'Sätze pro Muskelgruppe: direkte Sätze, d. h. nur wo die Gruppe Hauptmuskel der Übung ist (Nebenmuskeln zählen nicht); Aufwärmsätze zählen nicht.',
    '',
    `| Woche ab | Trainings | ${groups.join(' | ')} |`,
    `|---|---|${groups.map(() => '---').join('|')}|`,
  ]
  weeks.forEach((w, i) => {
    out.push(`| ${dateDay.format(w)} | ${perWeek[i]} | ${groups.map((g) => fmtNum(round1(sets.get(w)?.[g] ?? 0))).join(' | ')} |`)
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
export const exerciseMapOf = (data: Pick<CoachData, 'customExercises'>) =>
  new Map<string, Exercise>([...EXERCISES, ...data.customExercises].map((e) => [e.id, e]))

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

function build(data: CoachData, now: number, tier: Tier, omitBefore = 0): string {
  const exMap = exerciseMapOf(data)
  const name = (id: string) => exMap.get(id)?.name ?? 'Unbekannte Übung'
  const weeks = lastWeeks(now, WEEKS)
  const since = weeks[0]

  const lines: string[] = [
    `# Trainingsdaten des Nutzers (Stand: ${dateLong.format(now)})`,
    'Alle Gewichte sind in kg. Sätze stehen als Gewicht×Wiederholungen, bei Körpergewicht nur als Wiederholungen, bei Zeitübungen als Dauer. (F) = bis zum Versagen, (D) = Dropsatz. Aufwärmsätze und als Ausreisser markierte Sätze sind weggelassen. Das geschätzte 1RM berechnet sich nach Epley.',
    '',
    ...goalsSection(data, now),
    '',
    ...routinesSection(data, name),
    '',
    `## Trainings der letzten ${WEEKS} Wochen (ältestes zuerst)`,
  ]

  const recent = data.workouts.filter((w) => w.startedAt >= since).sort((a, b) => a.startedAt - b.startedAt)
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

  lines.push('', ...weeklySection(data, exMap, weeks), '', ...recordsSection(data, name))
  return lines.join('\n')
}

/**
 * Kompakte Übersicht über Routinen, Trainings, Wochenstatistik und Bestleistungen als Markdown-Text.
 * Wird der Text zu lang, werden ältere Wochen stufenweise stärker zusammengefasst.
 */
export function buildCoachContext(data: CoachData, now: number = Date.now()): string {
  let text = ''
  for (const tier of [0, 1, 2, 3, 4] as const) {
    text = build(data, now, tier)
    if (text.length <= MAX_CHARS) return text
  }
  // Immer noch zu lang: älteste Wochen der Trainingsliste weglassen (die Wochenstatistik bleibt).
  const weeks = lastWeeks(now, WEEKS)
  for (const from of weeks.slice(1)) {
    text = build(data, now, 4, from)
    if (text.length <= MAX_CHARS) return text
  }
  return text
}
