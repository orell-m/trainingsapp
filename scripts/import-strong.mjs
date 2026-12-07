// Wandelt einen Strong-Export (CSV, deutsche Spaltennamen) in eine Sicherungsdatei um, die sich in der
// App über Verlauf → Importieren laden lässt.
//
//   node scripts/import-strong.mjs <strong.csv> <ausgabe.json>
//
// Die Ausgabe enthält persönliche Trainingsdaten: nicht ins Repository legen (siehe .gitignore).
import { readFileSync, writeFileSync } from 'node:fs'

const [, , input, output] = process.argv
if (!input || !output) {
  console.error('Aufruf: node scripts/import-strong.mjs <strong.csv> <ausgabe.json>')
  process.exit(1)
}

// --- Zuordnung Strong-Name → Übung der Datenbank --------------------------------------------
// Alles, was hier fehlt, wird als eigene Übung mit dem Strong-Namen angelegt (siehe CUSTOM).
const DB = {
  'Pull Up': 'Pullups',
  'Chin Up': 'Chin-Up',
  'Push Up': 'Pushups',
  'Triceps Extension (Cable)': 'Cable_Rope_Overhead_Triceps_Extension',
  'Triceps Extension': 'Triceps_Pushdown',
  'Triceps Extension (Machine)': 'Machine_Triceps_Extension',
  'Lateral Raise (Dumbbell)': 'Side_Lateral_Raise',
  'Lateral Raise (Cable)': 'Standing_Low-Pulley_Deltoid_Raise',
  'Incline Bench Press (Dumbbell)': 'Incline_Dumbbell_Press',
  'Incline Bench Press (Barbell)': 'Barbell_Incline_Bench_Press_-_Medium_Grip',
  'Incline Bench Press (Smith Machine)': 'Smith_Machine_Incline_Bench_Press',
  'Bench Press (Barbell)': 'Barbell_Bench_Press_-_Medium_Grip',
  'Bench Press (Dumbbell)': 'Dumbbell_Bench_Press',
  'Squat (Barbell)': 'Barbell_Squat',
  'Squat (Smith Machine)': 'Smith_Machine_Squat',
  'Squat (Dumbbell)': 'Dumbbell_Squat',
  'Goblet Squat (Kettlebell)': 'Goblet_Squat',
  'Hack Squat': 'Hack_Squat',
  'Bicep Curl (Dumbbell)': 'Dumbbell_Bicep_Curl',
  'Bicep Curl (Machine)': 'Machine_Bicep_Curl',
  'Bicep Curl (Cable)': 'Standing_Biceps_Cable_Curl',
  'Bicep Curl (Barbell)': 'Barbell_Curl',
  'Hammer Curl (Dumbbell)': 'Hammer_Curls',
  'Incline Curl (Dumbbell)': 'Incline_Dumbbell_Curl',
  'Preacher Curl (Barbell)': 'Preacher_Curl',
  'Bayesian Curl (Cable)': 'extra-bayesian-curl-cable',
  'Forearm Curl (Cable)': 'Cable_Wrist_Curl',
  'Shoulder Press (Kurzhantel)': 'Dumbbell_Shoulder_Press',
  'Shoulder Press (Machine)': 'Machine_Shoulder_Military_Press',
  'Shoulder Press (Plate Loaded)': 'Leverage_Shoulder_Press',
  'Overhead Press (Barbell)': 'Standing_Military_Press',
  'Arnold Press (Dumbbell)': 'Arnold_Dumbbell_Press',
  'Front Raise (Dumbbell)': 'Front_Dumbbell_Raise',
  'Leg Extension (Machine)': 'Leg_Extensions',
  'Lying Leg Curl (Machine)': 'Lying_Leg_Curls',
  'Seated Leg Curl (Machine)': 'Seated_Leg_Curl',
  'Stehende Leg Curl': 'Standing_Leg_Curl',
  'Reverse Fly (Machine)': 'Reverse_Machine_Flyes',
  'Reverse Fly (Dumbbell)': 'Reverse_Flyes',
  'Chest Fly': 'Butterfly',
  'Chest Fly (Dumbbell)': 'Dumbbell_Flyes',
  'Incline Chest Fly (Dumbbell)': 'Incline_Dumbbell_Flyes',
  'Cable Crossover': 'Cable_Crossover',
  'Chest Press (Machine)': 'Machine_Bench_Press',
  'Chest Dip': 'Dips_-_Chest_Version',
  'Romanian Deadlift (Barbell)': 'Romanian_Deadlift',
  'Deadlift (Barbell)': 'Barbell_Deadlift',
  'Hanging Leg Raise': 'Hanging_Leg_Raise',
  'Sit Up': 'Sit-Up',
  'Cable Crunch': 'Cable_Crunch',
  'Crunch (Machine)': 'Ab_Crunch_Machine',
  'Seated Row (Cable)': 'Seated_Cable_Rows',
  'Face Pull (Cable)': 'Face_Pull',
  'Lat Pulldown (Cable)': 'Wide-Grip_Lat_Pulldown',
  'Lat Pulldown (Single Arm)': 'One_Arm_Lat_Pulldown',
  'Bent Over Row (Barbell)': 'Bent_Over_Barbell_Row',
  'Bent Over One Arm Row (Dumbbell)': 'One-Arm_Dumbbell_Row',
  'Iso-Lateral Row (Machine)': 'Leverage_Iso_Row',
  'Incline Row (Dumbbell)': 'Dumbbell_Incline_Row',
  'T Bar Row': 'T-Bar_Row_with_Handle',
  'Back Extension': 'Hyperextensions_Back_Extensions',
  'Shrug (Dumbbell)': 'Dumbbell_Shrug',
  'Standing Calf Raise (Dumbbell)': 'Standing_Dumbbell_Calf_Raise',
  'Seated Calf Raise (Plate Loaded)': 'Seated_Calf_Raise',
  'Calf Press (Matrix)': 'Calf_Press',
  'Calf Press on Seated Leg Press': 'Calf_Press_On_The_Leg_Press_Machine',
  'Leg Press': 'Leg_Press',
  'Bulgarian Split Squat': 'Split_Squat_with_Dumbbells',
  'Lunge (Dumbbell)': 'Dumbbell_Lunges',
  'Hip Abductor (Machine)': 'Thigh_Abductor',
  'Hip Adductor (Machine)': 'Thigh_Adductor',
}

// Nicht zugeordnete Übungen werden eigene Übungen: [Muskelgruppe, Equipment | null, 'time' für reine Zeit-Übungen].
const CUSTOM = {
  'Lat Pulldown (Machine)': ['Rücken', 'machine'],
  'Seated Row (Machine)': ['Rücken', 'machine'],
  'Pullover (Dumbbell)': ['Rücken', 'dumbbell'],
  'Pullover (Cable)': ['Rücken', 'cable'],
  'Pullover (Machine)': ['Rücken', 'machine'],
  'Pendlay Row (Barbell)': ['Rücken', 'barbell'],
  'Back Extension (Machine)': ['Rücken', 'machine'],
  'Neck Curl': ['Nacken', null],
  'Nacken Workout': ['Nacken', null],
  'Lateral Raise (Machine)': ['Schultern', 'machine'],
  'Shoulder Press (Ez-Hantel)': ['Schultern', 'e-z curl bar'],
  'Shrug (auf Bank)': ['Rücken', 'dumbbell'],
  'Reverse Fly Einarmig (Machine)': ['Schultern', 'machine'],
  'Pike Push Up': ['Schultern', 'body only'],
  'Pec Deck (Machine)': ['Brust', 'machine'],
  'Chest Fly (Band)': ['Brust', 'bands'],
  'Iso-Lateral Chest Press (Machine)': ['Brust', 'machine'],
  'Chest Dip (Assisted)': ['Brust', 'machine'],
  'Triceps Extension (Dumbbell)': ['Trizeps', 'dumbbell'],
  'Skullcrusher (Dumbbell)': ['Trizeps', 'dumbbell'],
  'Kick Back (Dumbell)': ['Trizeps', 'dumbbell'],
  'Triceps Pushdown (Cable - Straight Bar)': ['Trizeps', 'cable'],
  'Reverse Forearm Curls (Cable)': ['Unterarme', 'cable'],
  'AGT Split Squat': ['Beine', null],
  'Seated Leg Press (Machine)': ['Beine', 'machine'],
  'Calf Press on Leg Press': ['Beine', 'machine'],
  'Romanian Deadlift (Dumbbell)': ['Beine', 'dumbbell'],
  'Hip Thrust (Machine)': ['Beine', 'machine'],
  'Tibialis Raises': ['Beine', null],
  'Toe Raises': ['Beine', null],
  'Sumo Kniebeugen': ['Beine', null],
  'Jumg Squat (mit Gewicht)': ['Beine', null],
  'Approach Depth Jump': ['Beine', null],
  'Pogo Jump': ['Beine', null],
  'Standweitsprung': ['Beine', null],
  'Burpee': ['Beine', 'body only'],
  'Hanging Knee Raise': ['Core', 'body only'],
  'Dragon Flag': ['Core', 'body only'],
  'Bauch Workout': ['Core', null],
  'Bauch-Workout 2': ['Core', null],
  // Reine Zeit-Übungen (Sekunden statt Wiederholungen) werden unten automatisch erkannt.
  Hangen: ['Rücken', 'body only'],
  Plank: ['Core', 'body only'],
  'Side Plank': ['Core', 'body only'],
  'Hollow Body Hold': ['Core', 'body only'],
  'Tuck Front Lever': ['Rücken', 'body only'],
  'Frog Stand': ['Core', 'body only'],
  Einbeinstand: ['Beine', 'body only'],
  'Pull Aufwärmen': ['Rücken', null],
  'Push Aufwärmen': ['Brust', null],
  'Running (Treadmill)': ['Beine', 'machine'],
}

// Dauer von Strong ("1h 4min", "27min", "23s"); unrealistisch lange Trainings (vergessenes Beenden) werden geschätzt.
const MAX_PLAUSIBLE_MIN = 240
function parseMinutes(text) {
  const h = /(\d+)\s*h/.exec(text)
  const m = /(\d+)\s*min/.exec(text)
  const s = /(\d+)\s*s\b/.exec(text)
  return (h ? +h[1] * 60 : 0) + (m ? +m[1] : 0) + (s ? +s[1] / 60 : 0)
}

// --- CSV lesen -------------------------------------------------------------------------------
function parseCsv(text) {
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      }
      else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      row.push(cell)
      cell = ''
    }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      cell = ''
      if (row.some((x) => x !== '')) rows.push(row)
      row = []
    } else cell += c
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

const [header, ...body] = parseCsv(readFileSync(input, 'utf8').replace(/^﻿/, ''))
const col = (name) => {
  const i = header.indexOf(name)
  if (i < 0) throw new Error(`Spalte „${name}“ fehlt. Gefunden: ${header.join(', ')}`)
  return i
}
const C = {
  date: col('Datum'),
  workout: col('Workout-Name'),
  duration: col('Dauer'),
  exercise: col('Name der Übung'),
  order: col('Reihenfolge festlegen'),
  weight: col('Gewicht'),
  reps: col('Wiederh.'),
  seconds: col('Sekunden'),
  note: col('Notizen'),
  workoutNote: col('Workout-Notizen'),
}
for (const r of body) r[C.exercise] = r[C.exercise].trim()
const num = (x) => (x === '' || x == null ? 0 : parseFloat(x) || 0)

// Übungsnamen, bei denen alle Sätze nur Sekunden haben → Zeit-Übung
const timeOnly = new Map()
for (const r of body) {
  if (r[C.order] === 'Ruhezeit') continue
  const t = timeOnly.get(r[C.exercise]) ?? { all: true }
  if (!(num(r[C.seconds]) > 0 && num(r[C.reps]) === 0)) t.all = false
  timeOnly.set(r[C.exercise], t)
}

// Strong-Notizen sind hier nach Vorlage aufgebaut ("Ort: …", "Leistung: …", danach freier Text),
// Zeilenumbrüche stehen als "\n" im Text. Ort → Ort des Trainings, Leistung → Rückmeldungs-Notiz.
function parseWorkoutNote(raw) {
  const lines = raw.replace(/\\n/g, '\n').replace(/\r/g, '').split('\n')
  let location = ''
  let feedback = ''
  const rest = []
  for (let i = 0; i < lines.length; i++) {
    const ort = /^\s*Ort:\s*(.*)$/i.exec(lines[i])
    const leistung = /^\s*Leistung:\s*(.*)$/i.exec(lines[i])
    if (ort && !location) location = ort[1].replace(/\s+/g, ' ').trim()
    else if (leistung && !feedback) {
      // Alles ab "Leistung:" gehört zur Rückmeldung.
      feedback = [leistung[1], ...lines.slice(i + 1)].join('\n').trim()
      break
    } else rest.push(lines[i])
  }
  return { location, feedback, note: rest.join('\n').trim() }
}

// --- Daten für die App aufbauen ----------------------------------------------------------------
const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const customExercises = new Map()
const unknown = new Set()
function exerciseId(name) {
  if (DB[name]) return DB[name]
  const spec = CUSTOM[name]
  if (!spec) unknown.add(name)
  const [muscle, equipment] = spec ?? ['Core', null]
  const id = `custom-strong-${slug(name)}`
  if (!customExercises.has(id)) {
    const time = timeOnly.get(name)?.all
    customExercises.set(id, {
      // Gleicher Name wie die von Hand angelegten Übungen, damit die App sie beim Import zusammenführt.
      name: name === 'Reverse Forearm Curls (Cable)' ? 'Reverse Forearm Curl (Cable)' : name.trim(),
      id,
      custom: true,
      muscle,
      equipment,
      category: null,
      level: null,
      primary: [],
      secondary: [],
      images: [],
      description: '',
      photoId: null,
      ...(time ? { tracking: 'time' } : {}),
    })
  }
  return id
}

const SET_TYPE = { W: 'warmup', F: 'failure', D: 'drop' }
const byWorkout = new Map()
for (const r of body) {
  const list = byWorkout.get(r[C.date]) ?? []
  list.push(r)
  byWorkout.set(r[C.date], list)
}

const stats = { workouts: 0, sets: 0, skippedSets: 0, longFixed: [] }
const workouts = []
for (const [date, rows] of byWorkout) {
  const startedAt = new Date(date.replace(' ', 'T')).getTime() // lokale Zeit
  if (Number.isNaN(startedAt)) throw new Error(`Ungültiges Datum: ${date}`)
  const name = rows[0][C.workout].trim() || 'Training'
  const entries = new Map() // Übungsname → Eintrag
  const rests = new Map() // Übungsname → Ruhezeiten
  const notes = new Map()
  let workoutNote = ''
  let n = 0
  for (const r of rows) {
    const ex = r[C.exercise]
    if (!workoutNote && r[C.workoutNote].trim()) workoutNote = r[C.workoutNote].trim()
    if (r[C.order] === 'Ruhezeit') {
      rests.set(ex, [...(rests.get(ex) ?? []), num(r[C.seconds])])
      continue
    }
    let entry = entries.get(ex)
    if (!entry) {
      const eid = `strong-${date.replace(/\D/g, '')}-${entries.size}`
      entry = { id: eid, exerciseId: exerciseId(ex), restSeconds: 120, sets: [] }
      entries.set(ex, entry)
    }
    const seconds = num(r[C.seconds])
    const weight = num(r[C.weight])
    const set = {
      id: `${entry.id}-${entry.sets.length}`,
      type: SET_TYPE[r[C.order]] ?? 'normal',
      weight: weight > 0 ? weight : null,
      reps: timeOnly.get(ex)?.all ? null : num(r[C.reps]) || null,
      done: true,
    }
    if (timeOnly.get(ex)?.all) set.seconds = seconds
    entry.sets.push(set)
    if (r[C.note].trim()) notes.set(ex, [...new Set([...(notes.get(ex) ?? []), r[C.note].trim()])])
    n++
  }
  for (const [ex, entry] of entries) {
    const rs = rests.get(ex)
    if (rs?.length) {
      const freq = new Map()
      for (const s of rs) freq.set(s, (freq.get(s) ?? 0) + 1)
      entry.restSeconds = [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0]
    }
    if (notes.has(ex)) entry.note = notes.get(ex).join(' · ').replace(/\\n/g, '\n')
  }
  let minutes = parseMinutes(rows[0][C.duration])
  if (minutes > MAX_PLAUSIBLE_MIN) {
    const estimate = Math.min(90, Math.max(20, n * 3))
    stats.longFixed.push(`${date} „${name}“: ${rows[0][C.duration]} → ${estimate} min geschätzt`)
    minutes = estimate
  }
  const list = [...entries.values()]
  const parsed = parseWorkoutNote(workoutNote)
  // USA-Reise im Sommer 2026: in Pfund erfasst (Strong hat schon in kg umgerechnet, z. B. 15 lb = 6.8 kg).
  const inUsa = startedAt >= new Date(2026, 6, 21).getTime() && startedAt < new Date(2026, 7, 16).getTime()
  workouts.push({
    id: `strong-${date.replace(/\D/g, '')}`,
    templateId: null,
    name,
    ...(parsed.location ? { location: parsed.location } : {}),
    ...(inUsa ? { unit: 'lbs' } : {}),
    ...(parsed.note ? { note: parsed.note } : {}),
    ...(parsed.feedback ? { review: { rpe: null, rating: null, energy: null, note: parsed.feedback } } : {}),
    startedAt,
    finishedAt: startedAt + Math.round(minutes * 60000),
    exercises: list,
  })
  stats.workouts++
  stats.sets += n
}
workouts.sort((a, b) => b.startedAt - a.startedAt)

// Orte vereinheitlichen: gleiche Schreibweise bis auf Gross-/Kleinschreibung → häufigste Variante.
const variants = new Map()
for (const w of workouts) {
  if (!w.location) continue
  const k = w.location.toLowerCase()
  const v = variants.get(k) ?? new Map()
  v.set(w.location, (v.get(w.location) ?? 0) + 1)
  variants.set(k, v)
}
for (const w of workouts) {
  if (w.location) w.location = [...variants.get(w.location.toLowerCase())].sort((a, b) => b[1] - a[1])[0][0]
}

const backup = {
  app: 'trainingsapp',
  version: 1,
  exportedAt: new Date().toISOString(),
  templates: [],
  workouts,
  customExercises: [...customExercises.values()],
  exercisePrefs: {},
}
writeFileSync(output, JSON.stringify(backup))

// --- Prüfung gegen die Übungsdatenbank der App ------------------------------------------------
const dbIds = new Set(JSON.parse(readFileSync(new URL('../src/data/exercises.generated.json', import.meta.url), 'utf8')).map((e) => e.id))
dbIds.add('extra-bayesian-curl-cable')
const missing = [...new Set(Object.values(DB))].filter((id) => !dbIds.has(id))
const custom = [...customExercises.values()]
console.log(`${stats.workouts} Trainings, ${stats.sets} Sätze, ${workouts.reduce((a, w) => a + w.exercises.length, 0)} Übungseinträge`)
const locs = new Map()
for (const w of workouts) if (w.location) locs.set(w.location, (locs.get(w.location) ?? 0) + 1)
console.log(`Orte (${locs.size}): ` + [...locs].sort((a, b) => b[1] - a[1]).map(([l, n]) => `${l} ${n}×`).join(', '))
console.log(`${workouts.filter((w) => w.review).length} Trainings mit Rückmeldung (Leistung), ${workouts.filter((w) => w.note).length} mit Notiz`)
console.log(`${custom.length} eigene Übungen (${custom.filter((e) => e.tracking === 'time').length} davon Zeit-Übungen)`)
if (stats.longFixed.length) console.log('Unrealistische Dauer korrigiert:\n  ' + stats.longFixed.join('\n  '))
if (missing.length) console.log('FEHLER: unbekannte DB-IDs:', missing)
if (unknown.size) console.log('FEHLER: Übungen ohne Zuordnung:', [...unknown])
console.log(`Geschrieben: ${output}`)
if (missing.length || unknown.size) process.exit(2)
