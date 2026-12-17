import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { t } from '../i18n'

const START_DISTANCE = 10
const MAX_THRESHOLD = 140
const THRESHOLD_RATIO = 0.35
const COLLAPSE_MS = 200

interface Props {
  children: ReactNode
  onDelete: () => void
}

/** Zeile nach links wischen, um sie zu löschen (Finger und Maus). */
export function SwipeToDelete({ children, onDelete }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const start = useRef<{ x: number; y: number; id: number } | null>(null)
  const swiping = useRef(false)
  const suppressClick = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const [dx, setDx] = useState(0)
  const [phase, setPhase] = useState<'idle' | 'drag' | 'out' | 'collapse'>('idle')
  const [height, setHeight] = useState<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const reset = () => {
    start.current = null
    swiping.current = false
    setDx(0)
    setPhase('idle')
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (phase === 'out' || phase === 'collapse') return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
    suppressClick.current = false
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const s = start.current
    if (!s || s.id !== e.pointerId) return
    const mx = e.clientX - s.x
    const my = e.clientY - s.y
    if (!swiping.current) {
      if (Math.hypot(mx, my) <= START_DISTANCE) return
      if (Math.abs(mx) > Math.abs(my) && mx < 0) {
        swiping.current = true
        setPhase('drag')
        wrapRef.current?.setPointerCapture(e.pointerId)
      } else {
        start.current = null
        return
      }
    }
    setDx(Math.min(0, mx))
  }

  const onPointerUp = (e: React.PointerEvent) => {
    const s = start.current
    if (!s || s.id !== e.pointerId) return
    const wasSwiping = swiping.current
    start.current = null
    swiping.current = false
    if (!wasSwiping) return
    suppressClick.current = true
    window.setTimeout(() => (suppressClick.current = false), 400)
    const el = wrapRef.current
    const width = el?.offsetWidth ?? 0
    const threshold = Math.min(width * THRESHOLD_RATIO, MAX_THRESHOLD)
    if (-dx > threshold) {
      setPhase('out')
      setDx(-width)
      setHeight(el?.offsetHeight)
      timer.current = window.setTimeout(() => {
        setPhase('collapse')
        setHeight(0)
        timer.current = window.setTimeout(onDelete, COLLAPSE_MS)
      }, COLLAPSE_MS)
    } else {
      setDx(0)
      setPhase('idle')
    }
  }

  const onPointerCancel = (e: React.PointerEvent) => {
    if (start.current?.id === e.pointerId) reset()
  }

  const active = phase !== 'idle'
  return (
    <div
      ref={wrapRef}
      className={`swipe-row ${phase}`}
      style={height !== undefined ? { height } : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onClickCapture={(e) => {
        if (suppressClick.current) {
          e.stopPropagation()
          e.preventDefault()
          suppressClick.current = false
        }
      }}
    >
      {active && (
        <div className="swipe-bg" aria-hidden="true">
          {t('Löschen')}
        </div>
      )}
      <div className="swipe-content" style={{ transform: dx ? `translateX(${dx}px)` : undefined }}>
        {children}
      </div>
    </div>
  )
}
