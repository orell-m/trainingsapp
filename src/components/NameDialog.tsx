import { t } from '../i18n'
import { useState } from 'react'

/** Kleiner Dialog zum Eingeben eines Namens (z. B. für einen Routinenordner). */
export function NameDialog({
  title,
  initial = '',
  confirmLabel = t('Speichern'),
  onDone,
  onCancel,
}: {
  title: string
  initial?: string
  confirmLabel?: string
  onDone: (name: string) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(initial)
  const ok = name.trim().length > 0
  return (
    <div className="overlay center" onClick={onCancel}>
      <form
        className="name-dialog"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          if (ok) onDone(name.trim())
        }}
      >
        <h3>{title}</h3>
        <input autoFocus value={name} placeholder={t('Name')} onChange={(e) => setName(e.target.value)} />
        <div className="row-gap">
          <button type="button" className="btn-secondary" onClick={onCancel}>
            {t('Abbrechen')}
          </button>
          <button type="submit" className="btn-primary" disabled={!ok}>
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  )
}
