import type Anthropic from '@anthropic-ai/sdk'
import { EQUIPMENT_LABELS, MUSCLES, isHidden } from '../data/exercises'
import type { Exercise, ExerciseEntry, SetEntry, Template, Workout } from '../types'
import { fmtNum, fmtRest, fmtSeconds } from '../utils'
import { exerciseCounts, exerciseMapOf, recordText, type CoachData } from './context'

/** Längere Ergebnisse werden auf so viele Einträge gekürzt (mit Hinweis). */
const MAX_ENTRIES = 50

const dateFull = new Intl.DateTimeFormat('de-CH', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
const dateOnly = new Intl.DateTimeFormat('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric' })

// --- Werkzeug-Definitionen ----------------------------------------------------------

/** Nur lesende Werkzeuge. strict: true, damit die Eingaben dem Schema entsprechen. */
export const COACH_TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: 'get_workouts',
    description:
      'Liefert die Trainings des Nutzers in einem Zeitraum mit allen Sätzen (Gewicht in kg, Wiederholungen, Aufwärm- und Ausreisser-Markierung), Dauer, Bewertung und Notizen. Nützlich für Zeiträume, die über die letzten 8 Wochen der Datenübersicht hinausgehen.',
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Beginn des Zeitraums als ISO-Datum, z. B. 2026-01-31 (inklusive).' },
        to: { type: 'string', description: 'Ende des Zeitraums als ISO-Datum, z. B. 2026-03-01 (inklusive).' },
      },
      required: ['from', 'to'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_exercise_history',
    description:
      'Liefert den Verlauf einer Übung: Rekorde und alle Trainings, in denen die Übung vorkam, mit allen Sätzen. Die Übung wird per Name unscharf gesucht (englischer Bibliotheksname oder gängiger deutscher Begriff, z. B. «Bench Press» oder «Bankdrücken»).',
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        exercise: { type: 'string', description: 'Name der Übung, deutsch oder englisch.' },
      },
      required: ['exercise'],
      additionalProperties: false,
    },
  },
  {
    name: 'search_exercises',
    description:
      'Durchsucht die Übungsbibliothek (inklusive eigener Übungen) nach Name, optional eingeschränkt auf eine Muskelgruppe. Zeigt auch, wie oft der Nutzer die Übung schon gemacht hat.',
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Suchbegriff, deutsch oder englisch, z. B. «Kniebeuge» oder «lateral raise».' },
        muscle: {
          type: 'string',
          enum: [...MUSCLES, 'Sonstige'],
          description: 'Optional: nur Übungen dieser Muskelgruppe.',
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_routine',
    description: 'Liefert eine Routine vollständig: Ordner, Übungen, geplante Sätze (Gewicht, Wiederholungen), Pausen und Notizen. Der Name wird unscharf gesucht.',
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Name der Routine, z. B. «Push».' },
      },
      required: ['name'],
      additionalProperties: false,
    },
  },
]

// --- Eingabe prüfen -----------------------------------------------------------------

interface Schema {
  type: 'object'
  properties?: unknown
  required?: readonly string[] | null
  additionalProperties?: unknown
}

/** Prüft die Eingabe des Modells gegen das Schema des Werkzeugs; wirft einen Error mit Begründung. */
function validate(schema: Schema, input: unknown): Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new Error('Eingabe ist kein Objekt.')
  const obj = input as Record<string, unknown>
  const props = (schema.properties ?? {}) as Record<string, { type?: string; enum?: readonly string[] }>
  for (const key of schema.required ?? []) if (!(key in obj)) throw new Error(`Pflichtfeld «${key}» fehlt.`)
  for (const [key, value] of Object.entries(obj)) {
    const p = props[key]
    if (!p) {
      if (schema.additionalProperties === false) throw new Error(`Unbekanntes Feld «${key}».`)
      continue
    }
    if (p.type === 'string' && typeof value !== 'string') throw new Error(`Feld «${key}» muss ein Text sein.`)
    if (p.enum && !p.enum.includes(value as string)) throw new Error(`Feld «${key}» muss eines von ${p.enum.join(', ')} sein.`)
  }
  return obj
}

// --- Hilfen für Text und Suche -----------------------------------------------------

const SET_SUFFIX = { normal: '', warmup: ' (W)', failure: ' (F)', drop: ' (D)' } as const
const LEGEND = '(W) = Aufwärmsatz, (F) = bis zum Versagen, (D) = Dropsatz, [Ausreisser] = zählt in keiner Auswertung. Gewichte in kg.'

/** Ein Satz mit Einheit: «80 kg×8», bei Körpergewicht «12 Wdh.», bei Zeitübungen «45 s». */
export function fmtSet(s: SetEntry): string {
  const base =
    s.seconds != null
      ? fmtSeconds(s.seconds)
      : (s.weight ?? 0) > 0
        ? `${fmtNum(s.weight)} kg×${s.reps ?? '–'}`
        : `${s.reps ?? '–'} Wdh.`
  return `${base}${SET_SUFFIX[s.type]}${s.outlier ? ' [Ausreisser]' : ''}`
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** Gängige deutsche Begriffe (Wortanfang) → englische Suchwörter der Bibliothek. */
const DE_EN: [string, string[]][] = [
  ['bankdruck', ['bench', 'press']],
  ['schrägbank', ['incline', 'press']],
  ['schragbank', ['incline', 'press']],
  ['kniebeug', ['squat']],
  ['kreuzheb', ['deadlift']],
  ['rumanisch', ['romanian', 'deadlift']],
  ['klimmzug', ['pull', 'up']],
  ['klimmzuge', ['pull', 'up']],
  ['latzug', ['lat', 'pulldown']],
  ['rudern', ['row']],
  ['schulterdruck', ['shoulder', 'press']],
  ['seitheben', ['lateral', 'raise']],
  ['frontheben', ['front', 'raise']],
  ['bizepscurl', ['bicep', 'curl']],
  ['curl', ['curl']],
  ['trizeps', ['triceps']],
  ['bizeps', ['biceps']],
  ['beinpresse', ['leg', 'press']],
  ['beinstreck', ['leg', 'extension']],
  ['beinbeug', ['leg', 'curl']],
  ['wadenheb', ['calf', 'raise']],
  ['liegestutz', ['push', 'up']],
  ['fliegende', ['fly']],
  ['ausfallschritt', ['lunge']],
  ['kurzhantel', ['dumbbell']],
  ['langhantel', ['barbell']],
  ['kabelzug', ['cable']],
  ['bauch', ['crunch']],
  ['schulterzucken', ['shrug']],
  ['hüftheben', ['hip', 'thrust']],
  ['huftheben', ['hip', 'thrust']],
  ['dips', ['dip']],
  ['unterarm', ['forearm']],
]

/** Suchwörter: deutsche Begriffe werden ersetzt, alles andere bleibt. */
function queryTokens(query: string): string[] {
  const out: string[] = []
  for (const t of norm(query).split(' ').filter(Boolean)) {
    const hit = DE_EN.find(([stem]) => t.startsWith(norm(stem)))
    out.push(...(hit ? hit[1] : [t]))
  }
  return out
}

/** Editierabstand ≤ 1 (ein Tippfehler). */
function nearEqual(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1)
  const [long, short] = a.length > b.length ? [a, b] : [b, a]
  return long.slice(i + 1) === short.slice(i)
}

/** 1 = Wort kommt im Namen vor, 0.8 = ähnlich (Tippfehler), 0 = nicht vorhanden. */
function tokenScore(token: string, nameTokens: string[]): number {
  if (nameTokens.some((n) => n === token || (token.length >= 3 && n.includes(token)))) return 1
  if (token.length >= 5 && nameTokens.some((n) => nearEqual(n, token))) return 0.8
  return 0
}

interface Hit {
  exercise: Exercise
  score: number
  used: number
}

/** Übungen nach Treffergüte (alle Wörter vorhanden = 1), bei Gleichstand die häufiger trainierte zuerst. */
function findExercises(data: CoachData, query: string, muscle?: string): Hit[] {
  const tokens = queryTokens(query)
  if (!tokens.length) return []
  const used = exerciseCounts(data.workouts)
  const hits: Hit[] = []
  for (const exercise of exerciseMapOf(data).values()) {
    if (muscle && exercise.muscle !== muscle) continue
    // Ausgeblendete Übungen (Dehnen, Kettlebell usw.) nur, wenn sie schon trainiert wurden.
    if (isHidden(exercise) && !used.has(exercise.id)) continue
    const nameTokens = norm(exercise.name).split(' ')
    // «pull up» soll auch «Pullups» treffen: alle Wörter zusammengeschrieben im zusammengeschriebenen Namen.
    const joined = tokens.length > 1 && nameTokens.join('').includes(tokens.join(''))
    const score = joined ? 1 : tokens.reduce((sum, t) => sum + tokenScore(t, nameTokens), 0) / tokens.length
    if (score > 0) hits.push({ exercise, score, used: used.get(exercise.id) ?? 0 })
  }
  return hits.sort((a, b) => b.score - a.score || b.used - a.used || a.exercise.name.length - b.exercise.name.length)
}

function parseDay(text: string, end: boolean): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(text.trim())
  if (!m) throw new Error(`«${text}» ist kein ISO-Datum (erwartet: JJJJ-MM-TT).`)
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3] ) + (end ? 1 : 0))
  if (Number.isNaN(d.getTime())) throw new Error(`«${text}» ist kein gültiges Datum.`)
  return d.getTime()
}

const note = (label: string, text?: string | null) => (text?.trim() ? [`${label}: ${text.trim().replace(/\s+/g, ' ')}`] : [])

function workoutText(w: Workout, name: (id: string) => string): string[] {
  const meta: string[] = []
  if (w.finishedAt) meta.push(`${Math.round((w.finishedAt - w.startedAt) / 60000)} min`)
  if (w.location) meta.push(w.location)
  if (w.review?.rpe != null) meta.push(`RPE ${fmtNum(w.review.rpe)}/10`)
  if (w.review?.rating != null) meta.push(`Bewertung ${w.review.rating}/5`)
  if (w.review?.energy != null) meta.push(`Energie ${w.review.energy}/5`)
  const out = [`### ${dateFull.format(w.startedAt)} – ${w.name}${meta.length ? ` (${meta.join(', ')})` : ''}`]
  out.push(...note('Notiz', w.note), ...note('Rückmeldung', w.review?.note))
  for (const e of w.exercises) {
    out.push(`- ${name(e.exerciseId)}: ${e.sets.map(fmtSet).join(', ') || '(keine Sätze)'}${note(' – Notiz', e.note).join('')}`)
  }
  return out
}

// --- Die vier Werkzeuge ------------------------------------------------------------

function getWorkouts(data: CoachData, from: string, to: string): string {
  const start = parseDay(from, false)
  const end = parseDay(to, true)
  if (end <= start) throw new Error('«to» liegt vor «from».')
  const exMap = exerciseMapOf(data)
  const name = (id: string) => exMap.get(id)?.name ?? 'Unbekannte Übung'
  const all = data.workouts.filter((w) => w.startedAt >= start && w.startedAt < end).sort((a, b) => a.startedAt - b.startedAt)
  if (!all.length) return `Keine Trainings zwischen ${dateOnly.format(start)} und ${dateOnly.format(end - 1)}.`
  const shown = all.slice(-MAX_ENTRIES)
  const out = [`${all.length} Trainings zwischen ${dateOnly.format(start)} und ${dateOnly.format(end - 1)} (ältestes zuerst).`, LEGEND]
  if (shown.length < all.length) out.push(`GEKÜRZT: Es werden nur die neuesten ${MAX_ENTRIES} gezeigt; frage einen kleineren Zeitraum ab, um die älteren zu sehen.`)
  for (const w of shown) out.push(...workoutText(w, name))
  return out.join('\n')
}

function getExerciseHistory(data: CoachData, query: string): string {
  const hits = findExercises(data, query)
  const best = hits[0]
  if (!best || best.score < 0.8) {
    const alt = hits.slice(0, 5).map((h) => h.exercise.name)
    throw new Error(`Keine Übung zu «${query}» gefunden.${alt.length ? ` Ähnliche: ${alt.join(', ')}.` : ' Probiere search_exercises.'}`)
  }
  const ex = best.exercise
  const id = ex.id
  const sessions = data.workouts
    .filter((w) => w.exercises.some((e: ExerciseEntry) => e.exerciseId === id))
    .sort((a, b) => a.startedAt - b.startedAt)
  const out = [`## ${ex.name} (${ex.muscle}${ex.equipment ? `, ${EQUIPMENT_LABELS[ex.equipment] ?? ex.equipment}` : ''})`]
  const others = hits.filter((h) => h !== best && h.score >= best.score).slice(0, 4).map((h) => h.exercise.name)
  if (others.length) out.push(`Weitere Treffer mit gleicher Güte: ${others.join('; ')}.`)
  if (!sessions.length) return [...out, 'Der Nutzer hat diese Übung noch nie trainiert.'].join('\n')
  const records = recordText(data.workouts, id)
  out.push(`${sessions.length} Trainings.${records ? ` Rekorde: ${records}.` : ''}`, LEGEND)
  const shown = sessions.slice(-MAX_ENTRIES)
  if (shown.length < sessions.length) out.push(`GEKÜRZT: Es werden nur die neuesten ${MAX_ENTRIES} von ${sessions.length} Trainings gezeigt.`)
  for (const w of shown) {
    const sets = w.exercises.filter((e) => e.exerciseId === id).flatMap((e) => e.sets)
    out.push(`- ${dateFull.format(w.startedAt)}: ${sets.map(fmtSet).join(', ')}`)
  }
  return out.join('\n')
}

function searchExercises(data: CoachData, query: string, muscle?: string): string {
  const hits = findExercises(data, query, muscle)
  if (!hits.length) return `Keine Übungen zu «${query}»${muscle ? ` in «${muscle}»` : ''} gefunden.`
  const shown = hits.slice(0, MAX_ENTRIES)
  const out = [`${hits.length} Treffer für «${query}»${muscle ? ` (${muscle})` : ''}, beste zuerst.`]
  if (shown.length < hits.length) out.push(`GEKÜRZT: Es werden nur die besten ${MAX_ENTRIES} gezeigt; grenze die Suche ein.`)
  for (const { exercise: e, used } of shown) {
    const parts = [e.muscle, e.equipment ? (EQUIPMENT_LABELS[e.equipment] ?? e.equipment) : null, e.custom ? 'eigene Übung' : null, used ? `${used}× trainiert` : 'noch nie trainiert']
    out.push(`- ${e.name} (${parts.filter(Boolean).join(', ')})`)
  }
  return out.join('\n')
}

function routineText(t: Template, data: CoachData, name: (id: string) => string): string[] {
  const folder = data.folders.find((f) => f.id === t.folderId)
  const out = [`## ${t.name}${folder ? ` (Ordner «${folder.name}»${folder.active ? ', aktiv' : ''})` : ' (ohne Ordner)'}`]
  out.push(...note('Notiz', t.note), ...note('Ort', t.location))
  for (const e of t.exercises) {
    const planned = e.sets.filter((s) => (s.weight ?? 0) > 0 || (s.reps ?? 0) > 0 || s.seconds != null)
    const detail = planned.length ? ` (${e.sets.map((s) => fmtSet(s)).join(', ')})` : ''
    out.push(`- ${name(e.exerciseId)}: ${e.sets.length} Sätze${detail}, Pause ${fmtRest(e.restSeconds)}${note(' – Notiz', e.note).join('')}`)
  }
  if (!t.exercises.length) out.push('- (keine Übungen)')
  return out
}

function getRoutine(data: CoachData, query: string): string {
  const q = norm(query)
  const exMap = exerciseMapOf(data)
  const name = (id: string) => exMap.get(id)?.name ?? 'Unbekannte Übung'
  const exact = data.templates.filter((t) => norm(t.name) === q)
  const partial = data.templates.filter((t) => norm(t.name).includes(q) || q.includes(norm(t.name)))
  const found = exact.length ? exact : partial
  if (!found.length) {
    throw new Error(`Keine Routine «${query}» gefunden. Vorhandene: ${data.templates.map((t) => t.name).join(', ') || '(keine)'}.`)
  }
  return [LEGEND, ...found.slice(0, 5).flatMap((t) => routineText(t, data, name))].join('\n')
}

// --- Ausführung ---------------------------------------------------------------------

/** Führt ein Werkzeug aus. Wirft bei unbekanntem Namen, ungültiger Eingabe oder Fehlern. */
export function runTool(name: string, input: unknown, data: CoachData): string {
  const tool = COACH_TOOLS.find((t) => t.name === name)
  if (!tool) throw new Error(`Unbekanntes Werkzeug «${name}».`)
  const args = validate(tool.input_schema as Schema, input)
  switch (name) {
    case 'get_workouts':
      return getWorkouts(data, args.from as string, args.to as string)
    case 'get_exercise_history':
      return getExerciseHistory(data, args.exercise as string)
    case 'search_exercises':
      return searchExercises(data, args.query as string, args.muscle as string | undefined)
    case 'get_routine':
      return getRoutine(data, args.name as string)
    default:
      throw new Error(`Unbekanntes Werkzeug «${name}».`)
  }
}

/** Dezente Statuszeile für die Chat-Ansicht, z. B. «Schaut Verlauf von Bankdrücken an …». */
export function toolLabel(name: string, input: unknown): string {
  const a = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>
  const s = (k: string) => (typeof a[k] === 'string' ? (a[k] as string) : '…')
  const day = (k: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(k))
    return m ? `${m[3]}.${m[2]}.${m[1]}` : s(k)
  }
  switch (name) {
    case 'get_workouts':
      return `Schaut Trainings vom ${day('from')} bis ${day('to')} an …`
    case 'get_exercise_history':
      return `Schaut Verlauf von ${s('exercise')} an …`
    case 'search_exercises':
      return `Sucht Übungen zu «${s('query')}» …`
    case 'get_routine':
      return `Schaut Routine «${s('name')}» an …`
    default:
      return 'Schaut in deinen Daten nach …'
  }
}
