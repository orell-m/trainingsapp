import type { Goal, GoalFocus } from './types'
import { DAY_MS } from './utils'

export const GOAL_FOCI: { value: GoalFocus; label: string }[] = [
  { value: 'muscle', label: 'Muskelaufbau' },
  { value: 'strength', label: 'Kraft' },
  { value: 'fatloss', label: 'Fett abbauen' },
  { value: 'maintain', label: 'Fitness halten' },
  { value: 'comeback', label: 'Wiedereinstieg' },
  { value: 'custom', label: 'Eigenes' },
]

const FOCUS_LABEL = Object.fromEntries(GOAL_FOCI.map((f) => [f.value, f.label])) as Record<GoalFocus, string>

/** Das aktuelle Ziel (ohne Ende), sonst undefined. */
export const currentGoal = (goals: Goal[]): Goal | undefined => goals.find((g) => g.endedAt == null)

/** Titel eines Ziels: der Fokus, bei «Eigenes» der eigene Text. */
export const goalTitle = (g: Goal) => (g.focus === 'custom' ? g.text?.trim() || 'Eigenes Ziel' : FOCUS_LABEL[g.focus])

/** Zusatztext unter dem Titel (bei «Eigenes» ist der Text schon der Titel). */
export const goalDetail = (g: Goal) => (g.focus === 'custom' ? undefined : g.text?.trim() || undefined)

/** Frühere Ziele, neuestes zuerst. */
export const pastGoals = (goals: Goal[]) =>
  goals.filter((g) => g.endedAt != null).sort((a, b) => b.startedAt - a.startedAt)


/** Dauer als Text: «weniger als ein Tag», «5 Tage», «3 Wochen», «11 Monate», «2 Jahre». */
export function fmtSpan(from: number, to: number): string {
  const days = Math.max(0, Math.round((to - from) / DAY_MS))
  if (days < 1) return 'weniger als ein Tag'
  if (days < 14) return `${days} ${days === 1 ? 'Tag' : 'Tage'}`
  if (days < 60) return `${Math.round(days / 7)} Wochen`
  if (days < 700) return `${Math.round(days / 30.4)} Monate`
  const years = Math.round((days / 365) * 10) / 10
  return `${String(years).replace('.', ',')} Jahre`
}
