import type { Workout } from './types'

/** Wörtlich gespeicherte "\n" (Backslash + n) werden zu echten Zeilenumbrüchen. */
export const unescapeNewlines = (s: string) => s.replace(/\\n/g, '\n')

/**
 * Strong-Notizen sind nach Vorlage aufgebaut ("Ort: …", "Leistung: …", danach freier Text).
 * Ort → Ort des Trainings, Text ab "Leistung:" → Notiz der Rückmeldung, Rest → Trainingsnotiz.
 */
function splitStrongNote(raw: string) {
  const lines = unescapeNewlines(raw).replace(/\r/g, '').split('\n')
  let location = ''
  let feedback = ''
  const rest: string[] = []
  for (let i = 0; i < lines.length; i++) {
    const ort = /^\s*Ort:\s*(.*)$/i.exec(lines[i])
    const leistung = /^\s*Leistung:\s*(.*)$/i.exec(lines[i])
    if (ort && !location) location = ort[1].replace(/\s+/g, ' ').trim()
    else if (leistung && !feedback) {
      feedback = [leistung[1], ...lines.slice(i + 1)].join('\n').trim()
      break
    } else rest.push(lines[i])
  }
  return { location, feedback, note: rest.join('\n').trim() }
}

/**
 * Strong-Trainings der USA-Reise im Sommer 2026 wurden in Pfund erfasst (Strong hat die Werte schon in
 * kg umgerechnet: 15 lb = 6.8 kg). Sie bekommen die Einheit lbs, damit sie wieder als 15 lb erscheinen.
 * Zürcher Trainings davor (bis 20. Juli) und danach (ab 31. August) sind in kg.
 */
const USA_FROM = new Date(2026, 6, 21).getTime()
const USA_TO = new Date(2026, 7, 16).getTime()

/** Bereinigt Texte eines Trainings; Strong-Notizen (ID "strong-…") werden in Ort/Rückmeldung zerlegt. */
export function cleanWorkoutText(w: Workout): Workout {
  let { note, location, review } = w
  if (w.id.startsWith('strong-') && note && /(^|\n|\\n)\s*(Ort|Leistung):/i.test(note)) {
    const p = splitStrongNote(note)
    note = p.note || undefined
    location = location || p.location || undefined
    if (p.feedback && !review) review = { rpe: null, rating: null, energy: null, note: p.feedback }
  }
  const usa = w.id.startsWith('strong-') && !w.unit && w.startedAt >= USA_FROM && w.startedAt < USA_TO
  return {
    ...w,
    ...(usa ? { unit: 'lbs' as const } : {}),
    note: note ? unescapeNewlines(note) : note,
    location: location ? unescapeNewlines(location) : location,
    review: review?.note ? { ...review, note: unescapeNewlines(review.note) } : review,
    exercises: w.exercises.map((e) => (e.note ? { ...e, note: unescapeNewlines(e.note) } : e)),
  }
}
