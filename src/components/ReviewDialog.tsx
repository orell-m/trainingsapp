import { t } from '../i18n'
import { useState } from 'react'
import type { WorkoutReview } from '../types'
import { NoteField } from './ExerciseList'

interface Props {
  /** review: null, wenn übersprungen. */
  onDone: (review: WorkoutReview | null) => void
  onBack: () => void
  /** Vorbelegung beim nachträglichen Bearbeiten. */
  initial?: WorkoutReview | null
  skipLabel?: string
}

/** Reihe grosser Tipp-Felder; nochmaliges Antippen nimmt die Auswahl zurück. */
function Choice({
  label,
  hint,
  values,
  value,
  onChange,
  stars,
}: {
  label: string
  hint?: string
  values: number[]
  value: number | null
  onChange: (v: number | null) => void
  stars?: boolean
}) {
  return (
    <div className="review-field">
      <div className="review-label">
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </div>
      <div
        className="review-choices"
        role="group"
        aria-label={label}
        style={{ gridTemplateColumns: `repeat(${values.length > 5 ? 6 : values.length}, 1fr)` }}
      >
        {values.map((v) => {
          const on = stars ? value != null && v <= value : value === v
          return (
            <button
              key={v}
              className={`review-btn${on ? ' on' : ''}${stars ? ' star' : ''}`}
              aria-pressed={value === v}
              aria-label={stars ? t('{n} Sterne', { n: v }) : String(v)}
              onClick={() => onChange(value === v ? null : v)}
            >
              {stars ? '★' : v}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Kurze Rückmeldung nach dem Training: Anstrengung, Bewertung, Energie, Notiz. */
export function ReviewDialog({ onDone, onBack, initial, skipLabel = t('Überspringen') }: Props) {
  const [rpe, setRpe] = useState<number | null>(initial?.rpe ?? null)
  const [rating, setRating] = useState<number | null>(initial?.rating ?? null)
  const [energy, setEnergy] = useState<number | null>(initial?.energy ?? null)
  const [note, setNote] = useState(initial?.note ?? '')

  const empty = rpe == null && rating == null && energy == null && !note.trim()

  return (
    <div className="overlay center">
      <div className="preview review">
        <div className="preview-head">
          <button className="text-btn" onClick={onBack}>
            {t('Zurück')}
          </button>
          <h3>{t('Training bewerten')}</h3>
          <button className="text-btn" onClick={() => onDone(null)}>
            {skipLabel}
          </button>
        </div>

        <div className="preview-list">
          <Choice
            label={t('Anstrengung')}
            hint={t('0 = leicht, 10 = maximal hart')}
            values={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}
            value={rpe}
            onChange={setRpe}
          />
          <Choice label={t('Bewertung')} hint={t('Wie gut lief das Training?')} values={[1, 2, 3, 4, 5]} value={rating} onChange={setRating} stars />
          <Choice
            label={t('Energie zu Beginn')}
            hint={t('1 = erschöpft, 5 = topfit')}
            values={[1, 2, 3, 4, 5]}
            value={energy}
            onChange={setEnergy}
          />
          <div className="review-field">
            <div className="review-label">
              <strong>{t('Notiz')}</strong>
              <small>{t('optional')}</small>
            </div>
            <NoteField className="note-input" value={note} placeholder={t('Wie war’s?')} onChange={setNote} onBlur={() => {}} />
          </div>
        </div>

        <button
          className="btn-primary wide"
          onClick={() => onDone(empty ? null : { rpe, rating, energy, note: note.trim() || null })}
        >
          {t('Speichern')}
        </button>
      </div>
    </div>
  )
}
