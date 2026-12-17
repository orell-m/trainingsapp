// Wochen-Beschriftungen der Diagramme im Profil.
import { LOCALE } from './i18n'

/** Wochen, durch die man im Kalenderwochen-Modus blättern kann. */
export const MAX_WEEKS = 26
/** Wählbare Zeiträume des Profils in Wochen (URL-Parameter `zeitraum`). */
export const RANGE_WEEKS = [4, 8, 12, 26]

const shortDate = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' })
export const axisDate = new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: '2-digit' })

/** «30. Nov. – 6. Dez.» für die Woche, die am Montag `start` beginnt. */
export const weekLabel = (start: number) => {
  const end = new Date(start)
  end.setDate(end.getDate() + 6)
  return `${shortDate.format(start)} – ${shortDate.format(end)}`
}

/** «16. Nov. – 6. Dez.» von Beginn der ersten bis Ende der letzten Woche. */
export const weekRangeLabel = (firstStart: number, lastStart: number) => {
  const end = new Date(lastStart)
  end.setDate(end.getDate() + 6)
  return `${shortDate.format(firstStart)} – ${shortDate.format(end)}`
}

/** «11. Dez. – 17. Dez.» von Tag `from` bis Tag `to` (beide inklusive). */
export const dayRangeLabel = (from: number, to: number) => `${shortDate.format(from)} – ${shortDate.format(to)}`

/** Kalenderwoche nach ISO 8601 (die Woche mit dem ersten Donnerstag des Jahres ist Woche 1). */
export const isoWeek = (t: number) => {
  const d = new Date(t)
  const thursday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 3 - ((d.getDay() + 6) % 7))
  const jan4 = new Date(thursday.getFullYear(), 0, 4)
  return 1 + Math.round((thursday.getTime() - jan4.getTime()) / 86_400_000 / 7 - (3 - ((jan4.getDay() + 6) % 7)) / 7)
}
