import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { MutableRefObject } from 'react'
import { fmtNum } from '../utils'

/** Steuerung von aussen (eigener Zahlenblock): Taste drücken oder um einen Schritt verändern. */
export interface NumInputHandle {
  key: (k: string) => void
  step: (dir: 1 | -1) => void
}

interface Props {
  value: number | null
  onChange: (v: number | null) => void
  placeholder?: number | null
  decimal?: boolean
  className?: string
  onFocus?: (el: HTMLInputElement) => void
  onBlur?: () => void
  /** Schrittweite für + und − im Zahlenblock. */
  step?: number
  /** Eigener Zahlenblock statt Systemtastatur: Feld bleibt fokussierbar, die Tastatur erscheint nicht. */
  noKeyboard?: boolean
  /** Wird beim Fokus mit der Steuerung dieses Feldes belegt und beim Verlassen geleert. */
  handleRef?: MutableRefObject<NumInputHandle | null>
}

/** Zahlenfeld, das Komma und Punkt akzeptiert und Zwischenstände wie "12," zulässt. */
export function NumInput({ value, onChange, placeholder, decimal, className, onFocus, onBlur, step = 1, noKeyboard, handleRef }: Props) {
  const [text, setText] = useState(fmtNum(value))
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) {
      setText(fmtNum(value))
      return
    }
    // Während des Fokus nur ersetzen, wenn der Text nicht schon diesen Wert darstellt (z. B. «12,» bleibt).
    setText((prev) => {
      const n = prev.replace(',', '.')
      const parsed = n === '' || n === '.' ? null : parseFloat(n)
      return parsed === value ? prev : fmtNum(value)
    })
  }, [value])

  const pattern = decimal ? /^\d*[.,]?\d*$/ : /^\d*$/

  // Aktueller Stand für den Zahlenblock (Ref, damit die Funktionen im Handle nie veraltet sind)
  const live = useRef({ text, value, placeholder, step, decimal, pattern, onChange })
  useLayoutEffect(() => {
    live.current = { text, value, placeholder, step, decimal, pattern, onChange }
  })
  const selected = useRef(false)

  const commit = (raw: string) => {
    setText(raw)
    const normalized = raw.replace(',', '.')
    live.current.onChange(normalized === '' || normalized === '.' ? null : parseFloat(normalized))
  }

  const handle = useRef<NumInputHandle>({
    key: (k) => {
      const c = live.current
      // Markierter Inhalt wird durch die erste Eingabe ersetzt, wie beim Tippen
      const base = selected.current ? '' : c.text
      selected.current = false
      let next = base
      if (k === 'back') next = base.slice(0, -1)
      else if (k === ',') {
        if (!c.decimal || /[.,]/.test(base)) return
        next = base === '' ? '0,' : base + ','
      } else if (/^\d$/.test(k)) next = base + k
      else return
      if (!c.pattern.test(next)) return
      commit(next)
    },
    step: (dir) => {
      const c = live.current
      selected.current = false
      const cur = c.value ?? c.placeholder ?? 0
      const next = Math.max(0, Math.round((cur + dir * c.step) * 100) / 100)
      c.onChange(next)
      setText(fmtNum(next))
    },
  })

  return (
    <input
      className={className}
      inputMode={noKeyboard ? 'none' : decimal ? 'decimal' : 'numeric'}
      data-numpad={noKeyboard ? '' : undefined}
      value={text}
      placeholder={fmtNum(placeholder)}
      onFocus={(e) => {
        focused.current = true
        selected.current = true
        e.currentTarget.select()
        if (handleRef) handleRef.current = handle.current
        onFocus?.(e.currentTarget)
      }}
      onBlur={() => {
        focused.current = false
        selected.current = false
        if (handleRef && handleRef.current === handle.current) handleRef.current = null
        setText(fmtNum(value))
        onBlur?.()
      }}
      onChange={(e) => {
        const raw = e.target.value
        if (!pattern.test(raw)) return
        selected.current = false
        commit(raw)
      }}
    />
  )
}
