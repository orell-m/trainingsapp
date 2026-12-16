import { t } from '../i18n'
import { useEffect } from 'react'
import { useStore } from '../store'
import type { RestTimer } from '../types'
import { restSignal } from '../sound'
import { fmtDuration, fmtRest, useNow } from '../utils'

/** Trennlinie zwischen zwei Sets mit Pausenzeit; zeigt den Countdown, wenn diese Pause läuft. */
export function RestSeparator({
  seconds,
  rest,
  onClick,
}: {
  seconds: number
  rest: RestTimer | null
  onClick: () => void
}) {
  const now = useNow(rest ? 250 : null)
  if (rest) {
    const remaining = Math.max(0, (rest.endsAt - now) / 1000)
    const pct = Math.min(100, (remaining / rest.duration) * 100)
    return (
      <button className="rest-sep running" onClick={onClick}>
        <span className="rest-progress" style={{ width: `${pct}%` }} />
        <span className="t">{fmtDuration(Math.ceil(remaining))}</span>
      </button>
    )
  }
  return (
    <button className="rest-sep" aria-label={t('Ruhezeit {time} ändern', { time: fmtRest(seconds) })} onClick={onClick}>
      <span className="t">{fmtRest(seconds)}</span>
    </button>
  )
}

/** Leiste am unteren Rand während einer laufenden Pause. */
export function RestTimerBar() {
  const rest = useStore((s) => s.rest)
  const adjust = useStore((s) => s.adjustRest)
  const stop = useStore((s) => s.stopRest)
  const now = useNow(rest ? 250 : null)
  if (!rest) return null
  const remaining = Math.max(0, (rest.endsAt - now) / 1000)
  return (
    <div className="rest-bar">
      <button onClick={() => adjust(-15)}>−15</button>
      <div className="rest-bar-time">
        <small>{t('Pause')}</small>
        {fmtDuration(Math.ceil(remaining))}
      </div>
      <button onClick={() => adjust(15)}>+15</button>
      <button className="skip" onClick={stop}>
        {t('Überspringen')}
      </button>
    </div>
  )
}

/** Unsichtbar: beendet die Pause und spielt einen Ton, auch wenn man gerade auf einer anderen Seite ist. */
export function RestWatcher() {
  const rest = useStore((s) => s.rest)
  const stop = useStore((s) => s.stopRest)
  useEffect(() => {
    if (!rest) return
    const id = setTimeout(
      () => {
        // Erst beim Auslösen prüfen: War die App im Hintergrund, feuert der Timer verspätet,
        // dann soll kein Ton mehr kommen.
        if (Date.now() - rest.endsAt < 5000) restSignal()
        stop()
      },
      Math.max(0, rest.endsAt - Date.now()),
    )
    return () => clearTimeout(id)
  }, [rest, stop])
  return null
}
