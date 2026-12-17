import { useRef } from 'react'
import type { MouseEvent, PointerEvent } from 'react'

const DELAY_MS = 450
const MOVE_TOLERANCE = 10

/**
 * Langes Drücken (450 ms) erkennen. Ein Hook für viele Elemente: `bind(key, onTap)` liefert
 * die Eigenschaften für ein Element. Kurzes Tippen ruft onTap; nach einem langen Druck wird
 * der folgende click unterdrückt. Bewegung über 10 px (Scrollen) bricht ab.
 */
export function useLongPress<K>(onLongPress: (key: K) => void) {
  const timer = useRef<number | null>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const fired = useRef(false)

  const cancel = () => {
    if (timer.current != null) window.clearTimeout(timer.current)
    timer.current = null
    start.current = null
  }

  return (key: K, onTap: () => void) => ({
    onPointerDown: (e: PointerEvent) => {
      fired.current = false
      cancel()
      start.current = { x: e.clientX, y: e.clientY }
      timer.current = window.setTimeout(() => {
        timer.current = null
        fired.current = true
        navigator.vibrate?.(10)
        onLongPress(key)
      }, DELAY_MS)
    },
    onPointerMove: (e: PointerEvent) => {
      const s = start.current
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > MOVE_TOLERANCE) cancel()
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
    onClick: () => {
      if (fired.current) {
        fired.current = false
        return
      }
      onTap()
    },
  })
}
