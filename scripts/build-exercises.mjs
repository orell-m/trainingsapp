// Importiert die Übungsdatenbank free-exercise-db (Unlicense) und erzeugt die App-Daten.
//
//   node scripts/build-exercises.mjs split   englische Anleitungen in Übersetzungspakete aufteilen
//   node scripts/build-exercises.mjs         Index + deutsche Anleitungen erzeugen (prüft die Übersetzungen)
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const COMMIT = 'f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5'
const SOURCE = `https://raw.githubusercontent.com/yuhonas/free-exercise-db/${COMMIT}/dist/exercises.json`
const BATCH_SIZE = 45

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const enDir = join(root, 'scripts/translations/en')
const deDir = join(root, 'scripts/translations/de')
const dataDir = join(root, 'src/data')

const res = await fetch(SOURCE)
if (!res.ok) throw new Error(`Download fehlgeschlagen: ${res.status}`)
/** @type {any[]} */
const source = (await res.json()).sort((a, b) => a.id.localeCompare(b.id))

if (process.argv[2] === 'split') {
  mkdirSync(enDir, { recursive: true })
  for (let i = 0; i * BATCH_SIZE < source.length; i++) {
    const batch = Object.fromEntries(
      source.slice(i * BATCH_SIZE, (i + 1) * BATCH_SIZE).map((e) => [e.id, e.instructions]),
    )
    writeFileSync(join(enDir, `batch-${String(i + 1).padStart(2, '0')}.json`), JSON.stringify(batch, null, 1) + '\n')
  }
  console.log(`${Math.ceil(source.length / BATCH_SIZE)} Pakete nach ${enDir} geschrieben.`)
  process.exit(0)
}

// --- Übersetzungen einlesen und prüfen --------------------------------------
const de = {}
if (existsSync(deDir)) {
  for (const f of readdirSync(deDir).filter((f) => f.endsWith('.json'))) {
    Object.assign(de, JSON.parse(readFileSync(join(deDir, f), 'utf8')))
  }
}

const problems = []
const instructions = {}
for (const e of source) {
  const t = de[e.id]
  if (!t) problems.push(`fehlt: ${e.id}`)
  else if (t.length !== e.instructions.length)
    problems.push(`Schrittanzahl ${t.length} statt ${e.instructions.length}: ${e.id}`)
  else if (t.some((s) => !s || !s.trim())) problems.push(`leerer Schritt: ${e.id}`)
  instructions[e.id] = t && t.length ? t : e.instructions
}
const unknown = Object.keys(de).filter((id) => !source.some((e) => e.id === id))
unknown.forEach((id) => problems.push(`unbekannte ID in Übersetzung: ${id}`))

// --- Auswahl -----------------------------------------------------------------
// Nicht übernommen: Dehnen, Strongman, Kettlebell, Faszienrolle und Aufwärmübungen («Circles»,
// «Warm-up»). Ausnahmen: bereits trainierte Übungen.
const EXCLUDED_CATEGORIES = new Set(['stretching', 'strongman'])
const EXCLUDED_EQUIPMENT = new Set(['kettlebells', 'foam roll'])
const WARMUP = /circles?\b|warm ?up/i
const KEEP = new Set(['Goblet_Squat'])
const excluded = (e) =>
  !KEEP.has(e.id) &&
  (EXCLUDED_CATEGORIES.has(e.category) || EXCLUDED_EQUIPMENT.has(e.equipment) || WARMUP.test(e.name))
const selected = source.filter((e) => !excluded(e))
for (const id of Object.keys(instructions)) if (!selected.some((e) => e.id === id)) delete instructions[id]

// --- Ausgabe -----------------------------------------------------------------
const index = selected.map((e) => ({
  id: e.id,
  name: e.name,
  category: e.category,
  equipment: e.equipment ?? null,
  level: e.level,
  primary: e.primaryMuscles,
  secondary: e.secondaryMuscles,
  images: e.images,
}))

writeFileSync(join(dataDir, 'exercises.generated.json'), JSON.stringify(index) + '\n')
writeFileSync(join(dataDir, 'instructions.de.json'), JSON.stringify(instructions) + '\n')
// Englische Anleitungen (Originaltext) für dieselbe Auswahl.
const english = Object.fromEntries(selected.map((e) => [e.id, e.instructions]))
writeFileSync(join(dataDir, 'instructions.en.json'), JSON.stringify(english) + '\n')

console.log(`${index.length} Übungen geschrieben.`)
if (problems.length) {
  console.warn(`${problems.length} Übersetzungsprobleme (englischer Text als Ersatz):`)
  console.warn(problems.slice(0, 30).join('\n') + (problems.length > 30 ? '\n…' : ''))
  process.exitCode = 1
} else {
  console.log('Alle Übersetzungen vollständig.')
}
