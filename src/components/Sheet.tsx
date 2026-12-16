import { t } from '../i18n'
import { Icon, type IconName } from './Icon'

export interface SheetAction {
  label: string
  onClick: () => void
  danger?: boolean
  selected?: boolean
  icon?: IconName
  /** Rechtsbündiger Wert mit Pfeil, z. B. aktuelle Einstellung eines Untermenüs. */
  detail?: string
}

interface Props {
  title?: string
  actions: SheetAction[]
  onClose: () => void
}

/** Einfaches Action-Sheet, das von unten einfährt. */
export function Sheet({ title, actions, onClose }: Props) {
  const withIcons = actions.some((a) => a.icon)
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-group">
          {title && <div className="sheet-title">{title}</div>}
          {actions.map((a, i) => (
            <button
              key={`${i}-${a.label}`}
              className={`sheet-btn${withIcons ? ' left' : ''}${a.danger ? ' danger' : ''}${a.selected ? ' selected' : ''}`}
              onClick={() => {
                onClose()
                a.onClick()
              }}
            >
              {a.icon && (
                <span className="sheet-icon">
                  <Icon name={a.icon} />
                </span>
              )}
              <span className="sheet-label">
                {a.label}
                {a.selected && ' ✓'}
              </span>
              {a.detail !== undefined && <span className="sheet-detail">{a.detail} ›</span>}
            </button>
          ))}
        </div>
        <button className="sheet-btn cancel" onClick={onClose}>
          {t('Abbrechen')}
        </button>
      </div>
    </div>
  )
}
