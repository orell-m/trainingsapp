import { t } from '../i18n'
import { Segmented } from './Segmented'

const RANGES = [
  { value: 4, label: '4W' },
  { value: 8, label: '8W' },
  { value: 12, label: '12W' },
  { value: 26, label: '6M' },
]

/** Zeitraum-Wahl des Profils (Anzahl Wochen). */
export function RangePicker({ value, onChange }: { value: number; onChange: (weeks: number) => void }) {
  return <Segmented label={t('Zeitraum')} options={RANGES} value={value} onChange={onChange} />
}
