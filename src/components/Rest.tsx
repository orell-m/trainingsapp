import { t } from '../i18n'
import { useEffect, useSyncExternalStore } from 'react'
import { useStore } from '../store'
import type { RestTimer } from '../types'
import { restSignal, shortSignal } from '../sound'
import { fmtDuration, fmtRest, useNow } from '../utils'

/** Eine verpasste Pause: Die App war im Hintergrund, als sie endete. Nur im Speicher, nicht gespeichert. */
interface MissedRest {
  endsAt: number
  /** Seit wann die Meldung sichtbar ist; null, solange die App noch im Hintergrund ist. */
  shownAt: number | null
}

const MISSED_SHOW_MS = 10_000
const MISSED_MAX_MS = 3 * 60_000
let missed: MissedRest | null = null
let hideTimer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function setMissed(next: MissedRest | null) {
  missed = next
  clearTimeout(hideTimer)
  if (next?.shownAt != null) hideTimer = setTimeout(() => setMissed(null), MISSED_SHOW_MS)
  listeners.forEach((l) => l())
}

/** Zeigt die Meldung (und spielt einen kurzen Ton), sobald die App sichtbar ist und die Pause weniger als 3 Minuten her ist. */
function revealMissed() {
  if (!missed || missed.shownAt != null) return
  if (Date.now() - missed.endsAt > MISSED_MAX_MS) return setMissed(null)
  setMissed({ ...missed, shownAt: Date.now() })
  shortSignal()
}

function subscribeMissed(cb: () => void) {
  listeners.add(cb)
  return () => void listeners.delete(cb)
}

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
        <span className="rest-progress" style={{ transform: `scaleX(${pct / 100})` }} />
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
  const miss = useSyncExternalStore(subscribeMissed, () => missed)
  const now = useNow(rest || miss ? 250 : null)
  if (!rest) {
    if (!miss || miss.shownAt == null) return null
    return (
      <div className="rest-bar missed" role="status">
        <div className="rest-bar-time">
          <small>{t('Pause vorbei')}</small>
          {t('seit {time}', { time: fmtDuration(Math.max(0, Math.floor((now - miss.endsAt) / 1000))) })}
        </div>
      </div>
    )
  }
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
        const late = Date.now() - rest.endsAt
        if (late < 5000) restSignal()
        else if (late < MISSED_MAX_MS) {
          setMissed({ endsAt: rest.endsAt, shownAt: null })
          if (document.visibilityState === 'visible') revealMissed()
        }
        stop()
      },
      Math.max(0, rest.endsAt - Date.now()),
    )
    return () => clearTimeout(id)
  }, [rest, stop])
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') revealMissed()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])
  return null
}
