import { t } from '../i18n'
import type { WeightUnit } from '../types'

/** Gewichtseinheit für ein ganzes Training (z. B. Pfund auf Reisen in den USA). */
export function UnitSelect({ value, onChange }: { value: WeightUnit | undefined; onChange: (u: WeightUnit | undefined) => void }) {
  return (
    <div className="routine-meta">
      <label>
        <span className="label">{t('Gewichtseinheit dieses Trainings')}</span>
        <select value={value ?? ''} onChange={(e) => onChange((e.target.value || undefined) as WeightUnit | undefined)}>
          <option value="">{t('Einstellung der Übung (Standard)')}</option>
          <option value="kg">{t('Kilogramm (kg)')}</option>
          <option value="lbs">{t('Pfund (lbs)')}</option>
        </select>
      </label>
    </div>
  )
}
