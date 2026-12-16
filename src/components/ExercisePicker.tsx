import { t } from '../i18n'
import { searchText } from '../data/variants'
import { useMemo, useState } from 'react'
import { EQUIPMENT_LABELS, MUSCLES, isStrength } from '../data/exercises'
import { useLibrary } from '../store'
import { CustomExerciseForm } from './CustomExerciseForm'
import { ExerciseDetail } from './ExerciseDetail'
import { ExerciseThumb } from './ExerciseThumb'

interface Props {
  onAdd: (exerciseIds: string[]) => void
  onClose: () => void
  /** Einzelauswahl (Übung ersetzen): Antippen wählt sofort aus. */
  single?: boolean
}

const PAGE = 100
const norm = (s: string) => s.toLowerCase().replace(/[-_()]/g, ' ')

/** Vollbild-Auswahl von Übungen (Mehrfachauswahl, Suche, Filter, Details, eigene Übungen). */
export function ExercisePicker({ onAdd, onClose, single }: Props) {
  const library = useLibrary()
  const all = useMemo(
    () =>
      library
        .map((e) => ({ e, search: norm(searchText(e)) }))
        .sort((a, b) => Number(!!b.e.custom) - Number(!!a.e.custom) || a.e.name.localeCompare(b.e.name)),
    [library],
  )
  // Nur Equipment, zu dem es (sichtbare) Übungen gibt.
  const equipmentOptions = useMemo(
    () => Object.entries(EQUIPMENT_LABELS).filter(([k]) => library.some((e) => e.equipment === k)),
    [library],
  )

  const [query, setQuery] = useState('')
  const [muscle, setMuscle] = useState('Alle')
  const [equipment, setEquipment] = useState('alle')
  const [strengthOnly, setStrengthOnly] = useState(true)
  const [limit, setLimit] = useState(PAGE)
  const [selected, setSelected] = useState<string[]>([])
  const [detail, setDetail] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const words = norm(query).split(/\s+/).filter(Boolean)
  const filtered = all
    .filter(
      ({ e, search }) =>
        (muscle === 'Alle' || e.muscle === muscle) &&
        (equipment === 'alle' || e.equipment === equipment) &&
        (!strengthOnly || isStrength(e)) &&
        words.every((w) => search.includes(w)),
    )
    .map(({ e }) => e)

  const toggle = (id: string) => {
    if (single) return onAdd([id])
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  }

  // Filteränderung setzt die angezeigte Menge zurück.
  const resetting =
    <T,>(setter: (v: T) => void) =>
    (v: T) => {
      setter(v)
      setLimit(PAGE)
    }

  return (
    <div className="modal">
      <header className="topbar">
        <button className="text-btn" onClick={onClose}>
          {t('Abbrechen')}
        </button>
        <div className="topbar-title">{single ? t('Übung ersetzen') : t('Übung hinzufügen')}</div>
        {single ? (
          <span className="topbar-spacer" />
        ) : (
          <button className="btn-primary" disabled={!selected.length} onClick={() => onAdd(selected)}>
            {t('Hinzufügen')}{selected.length ? ` (${selected.length})` : ''}
          </button>
        )}
      </header>

      <div className="picker-controls">
        <input
          className="search"
          type="search"
          placeholder={t('{n} Übungen durchsuchen', { n: all.length })}
          value={query}
          onChange={(e) => resetting(setQuery)(e.target.value)}
        />
        <div className="chips">
          {['Alle', ...MUSCLES].map((m) => (
            <button key={m} className={`chip${muscle === m ? ' on' : ''}`} onClick={() => resetting(setMuscle)(m)}>
              {t(m)}
            </button>
          ))}
        </div>
        <div className="chips">
          {[['alle', t('Alles Equipment')], ...equipmentOptions].map(([k, label]) => (
            <button
              key={k}
              className={`chip small${equipment === k ? ' on' : ''}`}
              onClick={() => resetting(setEquipment)(k)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="toggle">
          <input type="checkbox" checked={strengthOnly} onChange={(e) => resetting(setStrengthOnly)(e.target.checked)} />
          {t('Nur Kraftübungen (ohne Dehnen, Cardio, Plyometrie)')}
        </label>
      </div>

      <div className="picker-list">
        <button className="picker-create" onClick={() => setCreating(true)}>
          {t('+ Eigene Übung erstellen')}
        </button>

        {filtered.slice(0, limit).map((e) => {
          const idx = selected.indexOf(e.id)
          return (
            <div key={e.id} className={`picker-item${idx >= 0 ? ' on' : ''}`}>
              <button className="picker-main" onClick={() => toggle(e.id)}>
                <ExerciseThumb exercise={e} />
                <span className="picker-text">
                  <strong>{e.name}</strong>
                  <small>
                    {t(e.muscle)}
                    {e.equipment ? ` · ${EQUIPMENT_LABELS[e.equipment] ?? e.equipment}` : ''}
                    {e.custom ? ` · ${t('eigene')}` : ''}
                  </small>
                </span>
                {idx >= 0 && <span className="pick-no">{idx + 1}</span>}
              </button>
              <button className="info-btn" aria-label={t('Details anzeigen')} onClick={() => setDetail(e.id)}>
                i
              </button>
            </div>
          )
        })}

        {filtered.length > limit && (
          <button className="btn-secondary wide" onClick={() => setLimit((l) => l + PAGE)}>
            {t('Mehr anzeigen ({n} weitere)', { n: filtered.length - limit })}
          </button>
        )}
        {filtered.length === 0 && <p className="empty">{t('Keine Übung gefunden.')}</p>}
      </div>

      {detail && <ExerciseDetail exerciseId={detail} onClose={() => setDetail(null)} />}
      {creating && (
        <CustomExerciseForm
          initialName={query}
          onClose={() => setCreating(false)}
          onSaved={(ex) => {
            if (single) return onAdd([ex.id])
            setSelected((s) => [...s, ex.id])
            setCreating(false)
            setQuery('')
            setMuscle('Alle')
            setEquipment('alle')
          }}
        />
      )}
    </div>
  )
}
