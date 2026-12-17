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
