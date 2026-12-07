import { useMemo, useState } from 'react'
import { EQUIPMENT_LABELS, EXERCISES, MUSCLES, isStrength } from '../data/exercises'
import { CustomExerciseForm } from '../components/CustomExerciseForm'
import { ExerciseDetail } from '../components/ExerciseDetail'
import { ExerciseThumb } from '../components/ExerciseThumb'
import { useStore } from '../store'

const PAGE = 100
const norm = (s: string) => s.toLowerCase().replace(/[-_()]/g, ' ')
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
  const custom = useStore((s) => s.customExercises)
  const workouts = useStore((s) => s.workouts)

  const all = useMemo(() => [...custom, ...EXERCISES].map((e) => ({ e, search: norm(e.name) })), [custom])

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

  // Jede Filteränderung setzt die angezeigte Menge zurück.
  const reset =
    <T,>(setter: (v: T) => void) =>
    (v: T) => {
      setter(v)
      setLimit(PAGE)
    }

  const words = norm(query).split(/\s+/).filter(Boolean)
  const filtered = all
    .filter(
      ({ e, search }) =>
        (muscle === 'Alle' || e.muscle === muscle) &&
        (equipment === 'alle' || e.equipment === equipment) &&
        (!strengthOnly || isStrength(e)) &&
        (done === 'alle' || (done === 'gemacht') === usage.has(e.id)) &&
        words.every((w) => search.includes(w)),
    )
    .map(({ e }) => e)
    .sort((a, b) => {
      const ua = usage.get(a.id)
      const ub = usage.get(b.id)
      const byName = a.name.localeCompare(b.name)
      if (sort === 'haeufig') return (ub?.count ?? 0) - (ua?.count ?? 0) || byName
      if (sort === 'zuletzt') return (ub?.last ?? 0) - (ua?.last ?? 0) || byName
      return byName
    })

  return (
    <div className="page">
      <h1>Übungen</h1>
      <input
        className="search"
        type="search"
        placeholder={`${all.length} Übungen durchsuchen`}
        value={query}
        onChange={(e) => reset(setQuery)(e.target.value)}
      />
      <div className="chips">
        {['Alle', ...MUSCLES].map((m) => (
          <button key={m} className={`chip${muscle === m ? ' on' : ''}`} onClick={() => reset(setMuscle)(m)}>
            {m}
          </button>
        ))}
      </div>
      <div className="chips">
        {[['alle', 'Alles Equipment'], ...Object.entries(EQUIPMENT_LABELS)].map(([k, label]) => (
          <button key={k} className={`chip small${equipment === k ? ' on' : ''}`} onClick={() => reset(setEquipment)(k)}>
            {label}
          </button>
        ))}
      </div>
      <div className="chips">
        {DONE.map(([k, label]) => (
          <button key={k} className={`chip small${done === k ? ' on' : ''}`} onClick={() => reset(setDone)(k)}>
            {label}
          </button>
        ))}
      </div>
      <div className="chips">
        <span className="chip-label">Sortieren:</span>
        {SORT.map(([k, label]) => (
          <button key={k} className={`chip small${sort === k ? ' on' : ''}`} onClick={() => reset(setSort)(k)}>
            {label}
          </button>
        ))}
      </div>
      <label className="toggle">
        <input type="checkbox" checked={strengthOnly} onChange={(e) => reset(setStrengthOnly)(e.target.checked)} />
        Nur Kraftübungen (ohne Dehnen, Cardio, Plyometrie)
      </label>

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
