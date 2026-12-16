import { t, plural, LANG } from './i18n'
import type { Goal, GoalFocus } from './types'
import { DAY_MS } from './utils'

export const GOAL_FOCI: { value: GoalFocus; label: string }[] = [
  { value: 'muscle', label: t('Muskelaufbau') },
  { value: 'strength', label: t('Kraft') },
  { value: 'fatloss', label: t('Fett abbauen') },
  { value: 'maintain', label: t('Fitness halten') },
  { value: 'comeback', label: t('Wiedereinstieg') },
  { value: 'custom', label: t('Eigenes') },
]

const FOCUS_LABEL = Object.fromEntries(GOAL_FOCI.map((f) => [f.value, f.label])) as Record<GoalFocus, string>

/** Das aktuelle Ziel (ohne Ende), sonst undefined. */
export const currentGoal = (goals: Goal[]): Goal | undefined => goals.find((g) => g.endedAt == null)

/** Titel eines Ziels: der Fokus, bei «Eigenes» der eigene Text. */
export const goalTitle = (g: Goal) => (g.focus === 'custom' ? g.text?.trim() || t('Eigenes Ziel') : FOCUS_LABEL[g.focus])

/** Zusatztext unter dem Titel (bei «Eigenes» ist der Text schon der Titel). */
export const goalDetail = (g: Goal) => (g.focus === 'custom' ? undefined : g.text?.trim() || undefined)

/** Frühere Ziele, neuestes zuerst. */
export const pastGoals = (goals: Goal[]) =>
  goals.filter((g) => g.endedAt != null).sort((a, b) => b.startedAt - a.startedAt)


/** Dauer als Text: «weniger als ein Tag», «5 Tage», «3 Wochen», «11 Monate», «2 Jahre». */
export function fmtSpan(from: number, to: number): string {
  const days = Math.max(0, Math.round((to - from) / DAY_MS))
  if (days < 1) return t('weniger als ein Tag')
  if (days < 14) return plural(days, t('{n} Tag'), t('{n} Tage'))
  if (days < 60) return t('{n} Wochen', { n: Math.round(days / 7) })
  if (days < 700) return t('{n} Monate', { n: Math.round(days / 30.4) })
  const years = Math.round((days / 365) * 10) / 10
  return t('{n} Jahre', { n: LANG === 'en' ? String(years) : String(years).replace('.', ',') })
}
