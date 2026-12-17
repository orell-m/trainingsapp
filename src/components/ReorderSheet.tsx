import { useEffect, useRef, useState } from 'react'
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
}

/** Fenster zum Umsortieren der Übungen durch Ziehen. Einträge sind Blöcke (Einzelübung oder Supersatz). */
export function ReorderSheet({ exercises, highlightId, groups, onChange, onClose }: Props) {
  const exMap = useExerciseMap()
  const [blocks, setBlocks] = useState(() => toBlocks(exercises))
  const [drag, setDrag] = useState<{ from: number; target: number; dy: number; step: number } | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<(HTMLDivElement | null)[]>([])
  const info = useRef<Drag | null>(null)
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
    setDrag({ from: d.from, target, dy, step: d.heights[d.from] + GAP })
  }

  const tick = () => {
    const d = info.current
    const list = listRef.current
    if (!d || !list) return
    const r = list.getBoundingClientRect()
    const y = pointerY.current
    let speed = 0
    if (y < r.top + EDGE) speed = -MAX_SPEED * Math.min(1, (r.top + EDGE - y) / EDGE)
    else if (y > r.bottom - EDGE) speed = MAX_SPEED * Math.min(1, (y - (r.bottom - EDGE)) / EDGE)
    if (speed !== 0) {
      const before = list.scrollTop
      list.scrollTop += speed
      if (list.scrollTop !== before) update()
    }
    raf.current = requestAnimationFrame(tick)
  }

  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const startDrag = (e: React.PointerEvent, from: number) => {
    const list = listRef.current
    if (!list) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const centers: number[] = []
    const heights: number[] = []
    itemRefs.current.forEach((el, i) => {
      if (!el) return
      centers[i] = el.offsetTop + el.offsetHeight / 2
      heights[i] = el.offsetHeight
    })
    pointerY.current = e.clientY
    info.current = { from, pointerId: e.pointerId, startY: e.clientY, startScroll: list.scrollTop, centers, heights }
    setDrag({ from, target: from, dy: 0, step: heights[from] + GAP })
    raf.current = requestAnimationFrame(tick)
  }

  const moveDrag = (e: React.PointerEvent) => {
    if (!info.current || e.pointerId !== info.current.pointerId) return
    pointerY.current = e.clientY
    update()
  }

  const endDrag = (e: React.PointerEvent, commit: boolean) => {
    const d = info.current
    if (!d || e.pointerId !== d.pointerId) return
    cancelAnimationFrame(raf.current)
    info.current = null
    if (commit && drag && drag.target !== drag.from) {
      setBlocks((prev) => {
        const next = [...prev]
        const [moved] = next.splice(drag.from, 1)
        next.splice(drag.target, 0, moved)
        return next
      })
    }
    setDrag(null)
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
    <div className="overlay" onClick={onClose}>
      <div className="sheet reorder-sheet" onClick={(e) => e.stopPropagation()}>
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
