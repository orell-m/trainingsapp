import { t } from '../i18n'
import { useDialog } from '../dialogs'

/** Zeigt die Dialoge aus dialogs.ts an. Einmal in der App einbinden. */
export function DialogHost() {
  const d = useDialog((s) => s.current)
  if (!d) return null
  return (
    <div className="overlay center dialog-overlay" onClick={() => d.resolve(false)}>
      <div className="dialog" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <p>{d.message}</p>
        <div className="dialog-actions">
          {d.cancellable && !d.preferCancel && (
            <button className="btn-secondary" onClick={() => d.resolve(false)}>
              {d.cancelLabel ?? t('Abbrechen')}
            </button>
          )}
          <button
            className={d.preferCancel ? 'btn-secondary' : d.danger ? 'btn-danger' : 'btn-primary'}
            autoFocus={!d.preferCancel}
            onClick={() => d.resolve(true)}
          >
            {d.confirmLabel ?? 'OK'}
          </button>
          {d.cancellable && d.preferCancel && (
            <button className="btn-primary" autoFocus onClick={() => d.resolve(false)}>
              {d.cancelLabel ?? t('Abbrechen')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
