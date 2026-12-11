import { useMemo, useState } from 'react'
import { EQUIPMENT_LABELS, MUSCLES, isStrength } from '../data/exercises'
import { CustomExerciseForm } from '../components/CustomExerciseForm'
import { ExerciseDetail } from '../components/ExerciseDetail'
import { ExerciseThumb } from '../components/ExerciseThumb'
import { useLibrary, useStore } from '../store'

const PAGE = 100
const norm = (s: string) => s.toLowerCase().replace(/[-_()]/g, ' ')
/** Wie localeCompare, aber einmal erstellt (schneller bei rund 680 Übungen). */
const byName = new Intl.Collator().compare
const dateFmt = new Intl.DateTimeFormat('de-CH', { day: 'numeric', month: 'short', year: '2-digit' })

type Done = 'alle' | 'gemacht' | 'nie'
type Sort = 'name' | 'haeufig' | 'zuletzt'

const DONE: [Done, string][] = [
  ['alle', 'Alle'],
  ['gemacht', 'Schon gemacht'],
  ['nie', 'Noch nie'],
]
const SORT: [Sort, string][] = [
  ['name', 'Name'],
  ['haeufig', 'Meist gemacht'],
  ['zuletzt', 'Zuletzt gemacht'],
]

/** Datenbank aller Übungen: Suche, Filter nach Muskelgruppe, Equipment und Häufigkeit, Details per Antippen. */
export function Exercises() {
  const library = useLibrary()
  const workouts = useStore((s) => s.workouts)

  // Einmal nach Name sortiert; die Filter behalten diese Reihenfolge.
  const all = useMemo(
    () => library.map((e) => ({ e, search: norm(e.name) })).sort((a, b) => byName(a.e.name, b.e.name)),
    [library],
  )
  // Nur Equipment, zu dem es (sichtbare) Übungen gibt.
  const equipmentOptions = useMemo(
    () => Object.entries(EQUIPMENT_LABELS).filter(([k]) => library.some((e) => e.equipment === k)),
    [library],
  )

  // Pro Übung: in wie vielen Trainings und wann zuletzt (nur abgeschlossene Trainings).
  const usage = useMemo(() => {
    const m = new Map<string, { count: number; last: number }>()
    for (const w of workouts) {
      for (const id of new Set(w.exercises.filter((e) => e.sets.length).map((e) => e.exerciseId))) {
        const u = m.get(id)
        if (!u) m.set(id, { count: 1, last: w.startedAt })
        else {
          u.count++
          u.last = Math.max(u.last, w.startedAt)
        }
      }
    }
    return m
  }, [workouts])

  const [query, setQuery] = useState('')
  const [muscle, setMuscle] = useState('Alle')
  const [equipment, setEquipment] = useState('alle')
  const [done, setDone] = useState<Done>('alle')
  const [sort, setSort] = useState<Sort>('name')
  const [strengthOnly, setStrengthOnly] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const [detail, setDetail] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [filtering, setFiltering] = useState(false)

  // Jede Filteränderung setzt die angezeigte Menge zurück.
  const reset =
    <T,>(setter: (v: T) => void) =>
    (v: T) => {
      setter(v)
      setLimit(PAGE)
    }

  // Aktive Filter als entfernbare Marken unter der Suche.
  const tags = [
    muscle !== 'Alle' && { key: 'muscle', label: muscle, clear: () => reset(setMuscle)('Alle') },
    equipment !== 'alle' && { key: 'equipment', label: EQUIPMENT_LABELS[equipment] ?? equipment, clear: () => reset(setEquipment)('alle') },
    done !== 'alle' && { key: 'done', label: DONE.find(([k]) => k === done)![1], clear: () => reset(setDone)('alle') },
    strengthOnly && { key: 'strength', label: 'Nur Kraftübungen', clear: () => reset(setStrengthOnly)(false) },
  ].filter((t) => t !== false)

  const filtered = useMemo(() => {
    const words = norm(query).split(/\s+/).filter(Boolean)
    const list = all
      .filter(
        ({ e, search }) =>
          (muscle === 'Alle' || e.muscle === muscle) &&
          (equipment === 'alle' || e.equipment === equipment) &&
          (!strengthOnly || isStrength(e)) &&
          (done === 'alle' || (done === 'gemacht') === usage.has(e.id)) &&
          words.every((w) => search.includes(w)),
      )
      .map(({ e }) => e)
    // sort ist stabil: bei Gleichstand bleibt die Namensreihenfolge.
    if (sort === 'haeufig') list.sort((a, b) => (usage.get(b.id)?.count ?? 0) - (usage.get(a.id)?.count ?? 0))
    if (sort === 'zuletzt') list.sort((a, b) => (usage.get(b.id)?.last ?? 0) - (usage.get(a.id)?.last ?? 0))
    return list
  }, [all, query, muscle, equipment, strengthOnly, done, usage, sort])

  return (
    <div className="page">
      <h1>Übungen</h1>
      <div className="search-row">
        <input
          className="search"
          type="search"
          placeholder={`${all.length} Übungen durchsuchen`}
          value={query}
          onChange={(e) => reset(setQuery)(e.target.value)}
        />
        <button className={`filter-btn${tags.length ? ' on' : ''}`} onClick={() => setFiltering(true)}>
          Filtern{tags.length ? ` (${tags.length})` : ''}
        </button>
      </div>
      {tags.length > 0 && (
        <div className="chips">
          {tags.map((t) => (
            <button key={t.key} className="chip small on" onClick={t.clear} aria-label={`${t.label} entfernen`}>
              {t.label} ✕
            </button>
          ))}
        </div>
      )}

      <p className="muted small">{filtered.length} Übungen</p>
      <button className="picker-create" onClick={() => setCreating(true)}>
        + Eigene Übung erstellen
      </button>

      <div className="exercise-db">
        {filtered.slice(0, limit).map((e) => {
          const u = usage.get(e.id)
          return (
            <button key={e.id} className="picker-main db-item" onClick={() => setDetail(e.id)}>
              <ExerciseThumb exercise={e} />
              <span className="picker-text">
                <strong>{e.name}</strong>
                <small>
                  {e.muscle}
                  {e.equipment ? ` · ${EQUIPMENT_LABELS[e.equipment] ?? e.equipment}` : ''}
                  {e.custom ? ' · eigene' : ''}
                </small>
                <small className={u ? 'db-used' : undefined}>
                  {u ? `${u.count}× gemacht · zuletzt ${dateFmt.format(u.last)}` : 'noch nie gemacht'}
                </small>
              </span>
            </button>
          )
        })}
        {filtered.length > limit && (
          <button className="btn-secondary wide" onClick={() => setLimit((l) => l + PAGE)}>
            Mehr anzeigen ({filtered.length - limit} weitere)
          </button>
        )}
        {filtered.length === 0 && <p className="empty">Keine Übung gefunden.</p>}
      </div>

      {filtering && (
        <div className="overlay center" onClick={() => setFiltering(false)}>
          <div className="preview" onClick={(e) => e.stopPropagation()}>
            <div className="preview-head">
              <button
                className="text-btn"
                onClick={() => {
                  setMuscle('Alle')
                  setEquipment('alle')
                  setDone('alle')
                  setStrengthOnly(false)
                  setLimit(PAGE)
                }}
              >
                Zurücksetzen
              </button>
              <h3>Filter</h3>
              <button className="text-btn" onClick={() => setFiltering(false)}>
                Fertig
              </button>
            </div>
            <div className="preview-list filter-form">
              <label>
                Muskelgruppe
                <select value={muscle} onChange={(e) => reset(setMuscle)(e.target.value)}>
                  <option value="Alle">Alle</option>
                  {MUSCLES.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
              <label>
                Equipment
                <select value={equipment} onChange={(e) => reset(setEquipment)(e.target.value)}>
                  <option value="alle">Alle</option>
                  {equipmentOptions.map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Schon gemacht?
                <select value={done} onChange={(e) => reset(setDone)(e.target.value as Done)}>
                  {DONE.map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Sortieren nach
                <select value={sort} onChange={(e) => reset(setSort)(e.target.value as Sort)}>
                  {SORT.map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="check">
                <input type="checkbox" checked={strengthOnly} onChange={(e) => reset(setStrengthOnly)(e.target.checked)} />
                Nur Kraftübungen (ohne Dehnen, Cardio, Plyometrie)
              </label>
            </div>
            <button className="btn-primary wide" onClick={() => setFiltering(false)}>
              {filtered.length} Übungen anzeigen
            </button>
          </div>
        </div>
      )}
      {detail && <ExerciseDetail exerciseId={detail} onClose={() => setDetail(null)} />}
      {creating && (
        <CustomExerciseForm
          initialName={query}
          onClose={() => setCreating(false)}
          onSaved={(ex) => {
            setCreating(false)
            setDetail(ex.id)
          }}
        />
      )}
    </div>
  )
}
