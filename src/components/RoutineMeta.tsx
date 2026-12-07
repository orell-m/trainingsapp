import { useId } from 'react'
import { useKnownLocations } from '../store'
import { NoteField } from './ExerciseList'

interface Props {
  location: string
  note: string
  onChange: (patch: { location?: string; note?: string }) => void
}

/** Ort (z. B. Gym) und Notiz für die ganze Routine bzw. das ganze Training. */
export function RoutineMeta({ location, note, onChange }: Props) {
  const listId = useId()
  const known = useKnownLocations()
  return (
    <div className="routine-meta">
      <label>
        <span className="label">Ort</span>
        <input
          list={listId}
          placeholder="z. B. Gym oder Zuhause"
          value={location}
          onChange={(e) => onChange({ location: e.target.value })}
        />
        <datalist id={listId}>
          {known.map((l) => (
            <option key={l} value={l} />
          ))}
        </datalist>
      </label>
      <label>
        <span className="label">Notizen</span>
        <NoteField
          className="note-input"
          value={note}
          placeholder="Notizen zur ganzen Routine …"
          onChange={(v) => onChange({ note: v })}
          onBlur={() => {}}
        />
      </label>
    </div>
  )
}
