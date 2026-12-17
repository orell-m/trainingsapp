import { useId, useState, type ReactNode } from 'react'
import { t } from '../i18n'
import { Icon } from './Icon'

interface Props {
  title: string
  /** Kleines Element direkt neben dem Titel, z. B. eine Anzahl. */
  badge?: ReactNode
  /** Erklärtext; der Info-Knopf klappt ihn innerhalb der Karte auf. */
  info?: ReactNode
  /** Text-Knopf rechts in der Kopfzeile, z. B. «Ändern». */
  action?: { label: string; onClick: () => void }
  children: ReactNode
}

/** Karte im Profil mit Kopfzeile (Titel, optional Info-Knopf und Aktion). */
export function ProfileCard({ title, badge, info, action, children }: Props) {
  const [open, setOpen] = useState(false)
  const id = useId()

  return (
    <section className="profile-card" aria-labelledby={id}>
      <div className="profile-card-head">
        <div className="profile-card-title">
          <h3 id={id}>{title}</h3>
          {badge}
        </div>
        {action && (
          <button className="profile-card-action" onClick={action.onClick}>
            {action.label}
          </button>
        )}
        {info && (
          <button className="info-toggle" aria-label={t('Erklärung')} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            <Icon name="info" size={20} />
          </button>
        )}
      </div>
      {info && open && <p className="profile-card-info">{info}</p>}
      {children}
    </section>
  )
}
