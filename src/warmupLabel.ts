import { plural, t } from './i18n'
import type { WarmupStep } from './settings'

/** «2 Sets · 50 % × 8, 75 % × 4» */
export const fmtWarmup = (scheme: WarmupStep[]) =>
  `${plural(scheme.length, t('{n} Set'), t('{n} Sets'))} · ${scheme
    .map((s) => (s.pct === 0 ? `${t('Stange')} × ${s.reps}` : `${s.pct} % × ${s.reps}`))
    .join(', ')}`
