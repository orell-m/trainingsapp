import { t } from '../i18n'

interface Props {
  /** Komma-Taste anzeigen (nur bei Gewicht) */
  decimal: boolean
  onKey: (key: string) => void
  onStep: (dir: 1 | -1) => void
  onDone: () => void
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

/** Eigener Zahlenblock mit + und −. Nimmt den Fokus des Feldes nicht weg. */
export function NumPad({ decimal, onKey, onStep, onDone }: Props) {
  // Fokus im Feld lassen: weder Zeiger noch Maus dürfen ihn verschieben
  const keep = {
    onPointerDown: (e: React.PointerEvent) => e.preventDefault(),
    onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
  }
  return (
    <div className="numpad" role="group" aria-label={t('Zahlenblock')} onContextMenu={(e) => e.preventDefault()}>
      <div className="numpad-keys">
        {KEYS.map((k) => (
          <button key={k} type="button" className="numpad-key" {...keep} onClick={() => onKey(k)}>
            {k}
          </button>
        ))}
        {decimal ? (
          <button type="button" className="numpad-key" aria-label={t('Komma')} {...keep} onClick={() => onKey(',')}>
            ,
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="numpad-key" {...keep} onClick={() => onKey('0')}>
          0
        </button>
        <button type="button" className="numpad-key" aria-label={t('Letzte Ziffer löschen')} {...keep} onClick={() => onKey('back')}>
          ⌫
        </button>
      </div>
      <div className="numpad-side">
        <button type="button" className="numpad-key" aria-label={t('Erhöhen')} {...keep} onClick={() => onStep(1)}>
          +
        </button>
        <button type="button" className="numpad-key" aria-label={t('Verringern')} {...keep} onClick={() => onStep(-1)}>
          −
        </button>
        <button type="button" className="numpad-key numpad-done" {...keep} onClick={onDone}>
          {t('Fertig')}
        </button>
      </div>
    </div>
  )
}
