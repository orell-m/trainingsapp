import { useEffect, useRef, useState } from 'react'
import { fmtNum } from '../utils'

interface Props {
  value: number | null
  onChange: (v: number | null) => void
  placeholder?: number | null
  decimal?: boolean
  className?: string
  onFocus?: () => void
  onBlur?: () => void
}

/** Zahlenfeld, das Komma und Punkt akzeptiert und Zwischenstände wie "12," zulässt. */
export function NumInput({ value, onChange, placeholder, decimal, className, onFocus, onBlur }: Props) {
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

  return (
    <input
      className={className}
      inputMode={decimal ? 'decimal' : 'numeric'}
      value={text}
      placeholder={fmtNum(placeholder)}
      onFocus={(e) => {
        focused.current = true
        e.currentTarget.select()
        onFocus?.()
      }}
      onBlur={() => {
        focused.current = false
        setText(fmtNum(value))
        onBlur?.()
      }}
      onChange={(e) => {
        const raw = e.target.value
        if (!pattern.test(raw)) return
        setText(raw)
        const normalized = raw.replace(',', '.')
        onChange(normalized === '' || normalized === '.' ? null : parseFloat(normalized))
      }}
    />
  )
}
