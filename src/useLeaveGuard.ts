import { t } from './i18n'
import { useCallback, useEffect, useRef } from 'react'
import { useBlocker } from 'react-router-dom'
import { ask } from './dialogs'

/**
 * Fragt nach, bevor eine Seite mit ungespeicherten Änderungen verlassen wird, egal ob über einen
 * Knopf, die Zurück-Taste oder die Zurück-Geste. Liefert eine Funktion, die das Verlassen ohne
 * Rückfrage erlaubt (vor dem Navigieren nach Speichern oder Löschen aufrufen).
 */
export function useLeaveGuard(dirty: boolean) {
  const allowed = useRef(false)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !allowed.current && currentLocation.pathname !== nextLocation.pathname,
  )

  useEffect(() => {
    if (blocker.state !== 'blocked') return
    void ask(t('Änderungen verwerfen?'), { confirmLabel: t('Verwerfen'), danger: true }).then((ok) =>
      ok ? blocker.proceed() : blocker.reset(),
    )
  }, [blocker])

  return useCallback(() => {
    allowed.current = true
  }, [])
}
