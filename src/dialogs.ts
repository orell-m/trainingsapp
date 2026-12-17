import { create } from 'zustand'

// Eigene Rückfrage- und Hinweisdialoge statt confirm()/alert(): Die Systemfenster des Browsers
// sehen fremd aus und werden z. B. im eingebauten Browser der Entwicklungsumgebung unterdrückt.
// Aufruf wie bisher, nur mit await: `if (!(await ask('Löschen?'))) return`.

interface DialogOptions {
  confirmLabel?: string
  cancelLabel?: string
  /** Bestätigen-Knopf in Warnfarbe (für Löschen/Verwerfen). */
  danger?: boolean
  /** Abbrechen ist die Standardwahl: blauer Knopf rechts mit Fokus, Bestätigen weiss links. Ergebnis bleibt: true = bestätigt. */
  preferCancel?: boolean
}

export interface DialogState extends DialogOptions {
  message: string
  /** false: reiner Hinweis mit nur einem OK-Knopf. */
  cancellable: boolean
  resolve: (ok: boolean) => void
}

export const useDialog = create<{ current: DialogState | null }>(() => ({ current: null }))

function open(message: string, cancellable: boolean, options: DialogOptions = {}) {
  return new Promise<boolean>((resolve) => {
    // Ein noch offener Dialog gilt als abgebrochen.
    useDialog.getState().current?.resolve(false)
    useDialog.setState({
      current: {
        message,
        cancellable,
        ...options,
        resolve: (ok) => {
          useDialog.setState({ current: null })
          resolve(ok)
        },
      },
    })
  })
}

/** Rückfrage mit Bestätigen/Abbrechen. Liefert true, wenn bestätigt wurde. */
export const ask = (message: string, options?: DialogOptions) => open(message, true, options)

/** Hinweis mit OK-Knopf. */
export const notice = async (message: string) => {
  await open(message, false, { confirmLabel: 'OK' })
}
