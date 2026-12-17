import { t } from '../i18n'
import { RANGE_WEEKS } from '../weekLabels'
import { Segmented } from './Segmented'

const RANGES = RANGE_WEEKS.map((value) => ({ value, label: value === 26 ? '6M' : `${value}W` }))

/** Zeitraum-Wahl des Profils (Anzahl Wochen). */
export function RangePicker({ value, onChange }: { value: number; onChange: (weeks: number) => void }) {
  return <Segmented label={t('Zeitraum')} options={RANGES} value={value} onChange={onChange} />
}
