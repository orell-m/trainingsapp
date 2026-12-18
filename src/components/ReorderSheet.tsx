import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { t, plural } from '../i18n'
import { entryName } from '../data/exercises'
import { toBlocks } from '../exerciseBlocks'
import { useExerciseMap } from '../store'
import type { ExerciseEntry } from '../types'
import { ExerciseThumb } from './ExerciseThumb'

const GAP = 8
const EDGE = 48
const MAX_SPEED = 14

interface Props {
  exercises: ExerciseEntry[]
  /** Id der Übung, auf deren Titel lange gedrückt wurde; ihr Block ist hervorgehoben. */
  highlightId: string
  /** Der Finger liegt noch auf dem Titel: Der hervorgehobene Block wird sofort gezogen. */
  initialDrag?: { pointerId: number; clientY: number }
  groups: Map<string, { letter: string; color: string }>
  onChange: (next: ExerciseEntry[]) => void
  onClose: () => void
}

interface Drag {
  from: number
  pointerId: number
  startY: number
  startScroll: number
  /** Mittelpunkte und Höhen der Blöcke zu Beginn (im Inhalt der scrollenden Liste). */
  centers: number[]
  heights: number[]
  /** Drag begann ausserhalb des Fensters (langer Druck auf den Titel): Events kommen über window. */
  external: boolean
  /** Auto-Scrollen erst, wenn der Finger einmal in der Liste war. */
  armed: boolean
}

interface DragView {
  from: number
  target: number
  dy: number
  step: number
}

/** Fenster zum Umsortieren der Übungen durch Ziehen. Einträge sind Blöcke (Einzelübung oder Supersatz). */
export function ReorderSheet({ exercises, highlightId, initialDrag, groups, onChange, onClose }: Props) {
  const exMap = useExerciseMap()
  const [blocks, setBlocks] = useState(() => toBlocks(exercises))
  const [drag, setDrag] = useState<DragView | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<(HTMLDivElement | null)[]>([])
  const info = useRef<Drag | null>(null)
  // Aktueller Stand für Listener, die nicht neu gebunden werden (kein veralteter State).
  const dragRef = useRef<DragView | null>(null)
  const blocksRef = useRef(blocks)
  const detach = useRef<(() => void) | null>(null)
  const suppressClickUntil = useRef(0)
  const pointerY = useRef(0)
  const raf = useRef(0)

  const update = () => {
    const d = info.current
    const list = listRef.current
    if (!d || !list) return
    const dy = pointerY.current - d.startY + (list.scrollTop - d.startScroll)
    const center = d.centers[d.from] + dy
    let target = 0
    d.centers.forEach((c, i) => {
      if (i !== d.from && c < center) target++
    })
    const view = { from: d.from, target, dy, step: d.heights[d.from] + GAP }
    dragRef.current = view
    setDrag(view)
  }

  const tick = () => {
    const d = info.current
    const list = listRef.current
    if (!d || !list) return
    const r = list.getBoundingClientRect()
    const y = pointerY.current
    if (!d.armed && y >= r.top && y <= r.bottom) d.armed = true
    let speed = 0
    if (d.armed) {
      if (y < r.top + EDGE) speed = -MAX_SPEED * Math.min(1, (r.top + EDGE - y) / EDGE)
      else if (y > r.bottom - EDGE) speed = MAX_SPEED * Math.min(1, (y - (r.bottom - EDGE)) / EDGE)
    }
    if (speed !== 0) {
      const before = list.scrollTop
      list.scrollTop += speed
      if (list.scrollTop !== before) update()
    }
    raf.current = requestAnimationFrame(tick)
  }

  const stopAll = () => {
    document.body.classList.remove('reorder-drag')
    cancelAnimationFrame(raf.current)
    detach.current?.()
    detach.current = null
    info.current = null
    dragRef.current = null
  }

  useEffect(() => stopAll, [])

  const finish = (commit: boolean) => {
    const d = info.current
    if (!d) return
    const cur = dragRef.current
    stopAll()
    setDrag(null)
    if (d.external) suppressClickUntil.current = performance.now() + 600
    if (commit && cur && cur.target !== cur.from) {
      const next = [...blocksRef.current]
      const [moved] = next.splice(cur.from, 1)
      next.splice(cur.target, 0, moved)
      blocksRef.current = next
      if (d.external) {
        onChange(next.flat())
        onClose()
      } else {
        setBlocks(next)
      }
    }
  }

  const beginDrag = (from: number, pointerId: number, clientY: number, external: boolean) => {
    const list = listRef.current
    if (!list) return
    stopAll()
    // Keine Textauswahl während des Ziehens; eine schon begonnene Auswahl (langer Druck) löschen.
    document.body.classList.add('reorder-drag')
    window.getSelection()?.removeAllRanges()
    const el = itemRefs.current[from]
    if (external && el) list.scrollTop = el.offsetTop - (list.clientHeight - el.offsetHeight) / 2
    const centers: number[] = []
    const heights: number[] = []
    itemRefs.current.forEach((item, i) => {
      if (!item) return
      centers[i] = item.offsetTop + item.offsetHeight / 2
      heights[i] = item.offsetHeight
    })
    // Der Block springt unter den Finger, soweit die Liste das zulässt; danach folgt er dessen Bewegung.
    let offset = 0
    if (external && el) {
      const r = list.getBoundingClientRect()
      const b = el.getBoundingClientRect()
      const lo = r.top + b.height / 2
      const hi = r.bottom - b.height / 2
      if (hi >= lo) offset = Math.min(hi, Math.max(lo, clientY)) - (b.top + b.height / 2)
    }
    pointerY.current = clientY
    info.current = {
      from,
      pointerId,
      startY: clientY - offset,
      startScroll: list.scrollTop,
      centers,
      heights,
      external,
      armed: !external,
    }
    update()
    raf.current = requestAnimationFrame(tick)

    // iOS Safari: Seite nicht scrollen lassen (sonst pointercancel).
    const block = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault()
    }
    document.addEventListener('touchmove', block, { passive: false })
    // iOS Safari: Textauswahl während des Ziehens ganz unterbinden.
    const noSelect = (e: Event) => e.preventDefault()
    document.addEventListener('selectstart', noSelect)
    const remove: (() => void)[] = [
      () => document.removeEventListener('touchmove', block),
      () => document.removeEventListener('selectstart', noSelect),
    ]
    if (external) {
      const move = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return
        pointerY.current = e.clientY
        update()
      }
      const up = (e: PointerEvent) => {
        if (e.pointerId === pointerId) finish(true)
      }
      const cancel = (e: PointerEvent) => {
        if (e.pointerId === pointerId) finish(false)
      }
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
      window.addEventListener('pointercancel', cancel)
      remove.push(() => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
        window.removeEventListener('pointercancel', cancel)
      })
    }
    detach.current = () => remove.forEach((fn) => fn())
  }

  // Langer Druck auf einen Titel: Block des hervorgehobenen Eintrags sofort am Finger.
  useLayoutEffect(() => {
    if (!initialDrag) return
    const from = blocksRef.current.findIndex((b) => b.some((e) => e.id === highlightId))
    if (from >= 0) beginDrag(from, initialDrag.pointerId, initialDrag.clientY, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const startDrag = (e: React.PointerEvent, from: number) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    beginDrag(from, e.pointerId, e.clientY, false)
  }

  const moveDrag = (e: React.PointerEvent) => {
    if (!info.current || info.current.external || e.pointerId !== info.current.pointerId) return
    pointerY.current = e.clientY
    update()
  }

  const endDrag = (e: React.PointerEvent, commit: boolean) => {
    const d = info.current
    if (!d || d.external || e.pointerId !== d.pointerId) return
    finish(commit)
  }

  // Verschiebung eines Eintrags während des Ziehens.
  const shiftOf = (i: number): number => {
    if (!drag) return 0
    const { from, target, dy, step } = drag
    if (i === from) return dy
    if (from < target && i > from && i <= target) return -step
    if (from > target && i >= target && i < from) return step
    return 0
  }

  return (
    <div
      className="overlay"
      onClick={() => {
        // Das Loslassen nach dem langen Druck darf das Fenster nicht per click schliessen.
        if (info.current || performance.now() < suppressClickUntil.current) return
        onClose()
      }}
    >
      <div className={`sheet reorder-sheet${initialDrag ? ' instant' : ''}`} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-group">
          <div className="sheet-title">{t('Reihenfolge ändern')}</div>
          <div className="reorder-list" ref={listRef}>
            {blocks.map((block, bi) => {
              const group = block[0].supersetId ? groups.get(block[0].supersetId) : undefined
              const dragging = drag?.from === bi
              return (
                <div
                  key={block[0].id}
                  ref={(el) => {
                    itemRefs.current[bi] = el
                  }}
                  className={`reorder-item${block.some((e) => e.id === highlightId) ? ' highlight' : ''}${dragging ? ' dragging' : ''}`}
                  style={{
                    transform: `translateY(${shiftOf(bi)}px)`,
                    ...(group ? { '--group-color': group.color } : {}),
                  } as React.CSSProperties}
                >
                  <div className="reorder-body">
                    {group && (
                      <div className="superset-label">
                        {t('Supersatz')} {group.letter}
                      </div>
                    )}
                    {block.map((e) => {
                      const sets = e.sets.filter((s) => s.type !== 'warmup').length
                      return (
                        <div className="reorder-row" key={e.id}>
                          <ExerciseThumb exercise={exMap.get(e.exerciseId)} />
                          <span className="reorder-name">{entryName(exMap, e)}</span>
                          <span className="reorder-sets">{plural(sets, t('{n} Set'), t('{n} Sets'))}</span>
                        </div>
                      )
                    })}
                  </div>
                  <button
                    type="button"
                    className="reorder-handle"
                    aria-label={t('Ziehen zum Umsortieren')}
                    onPointerDown={(e) => startDrag(e, bi)}
                    onPointerMove={moveDrag}
                    onPointerUp={(e) => endDrag(e, true)}
                    onPointerCancel={(e) => endDrag(e, false)}
                  >
                    ≡
                  </button>
                </div>
              )
            })}
          </div>
          <div className="reorder-actions">
            <button className="btn-secondary" onClick={onClose}>
              {t('Abbrechen')}
            </button>
            <button
              className="btn-primary"
              onClick={() => {
                onChange(blocks.flat())
                onClose()
              }}
            >
              {t('Fertig')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
