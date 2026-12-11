/**
 * Richtwerte für harte Sätze pro Muskelgruppe und Woche (5–30 Wiederholungen, 0–4 Wiederholungen
 * in Reserve), gezählt wie in profileStats.ts: Hauptmuskel 1, stark beteiligter Nebenmuskel 0.5.
 * Die Bereiche beziehen sich auf diese Summe; darüber hinaus wird keine indirekte Arbeit angenommen.
 *
 * Eigene Schätzung aus Dosis-Wirkungs-Daten (Pelland et al.: halbe Zählung passt am besten, kein
 * messbarer Zusatznutzen über ~31 Sätze pro Woche; Review: 12–20 Sätze für Trainierte) und den
 * RP-Volume-Landmarks ohne Annahme indirekter Arbeit, je Muskel nach Erholungsfähigkeit angepasst.
 * Startwerte für Fortgeschrittene, mit eigenen Daten zu kalibrieren. Von Hand gepflegt.
 */

export interface VolumeRange {
  /** Bereich für den Erhalt der Muskelmasse; darunter kann Masse verloren gehen. */
  maintenance: [number, number]
  /** Bereich für gutes Wachstum in einem Ganzkörperprogramm. */
  normal: [number, number]
  /** Bereich für einen priorisierten Muskel; null = nicht als Fokus vorgesehen. */
  focus: [number, number] | null
  /** Hinweis zum Muskel (Erholung, Ermüdung). */
  note?: string
}

/** Muskelgruppe der App → Richtwerte. Hüfte enthält nur noch die Adduktoren; Nacken hat keine Stufen. */
export const VOLUME_LANDMARKS: Record<string, VolumeRange> = {
  Brust: { maintenance: [4, 6], normal: [12, 20], focus: [20, 26] },
  Latissimus: { maintenance: [4, 6], normal: [12, 20], focus: [20, 26] },
  'Oberer Rücken': { maintenance: [4, 6], normal: [12, 20], focus: [20, 26] },
  Trapez: { maintenance: [4, 6], normal: [10, 18], focus: [18, 24] },
  'Unterer Rücken': {
    maintenance: [2, 4],
    normal: [6, 12],
    focus: null,
    note: 'Hohe Gesamtermüdung durch Kreuzheben und Kniebeugen, deshalb nicht als Fokus vorgesehen.',
  },
  'Vordere Schulter': { maintenance: [4, 6], normal: [10, 18], focus: [18, 24] },
  'Seitliche Schulter': { maintenance: [4, 6], normal: [12, 22], focus: [22, 30], note: 'Klein, erholt sich schnell.' },
  'Hintere Schulter': { maintenance: [4, 6], normal: [12, 22], focus: [22, 30], note: 'Klein, erholt sich schnell.' },
  Bizeps: { maintenance: [4, 6], normal: [12, 20], focus: [20, 28] },
  Trizeps: { maintenance: [4, 6], normal: [12, 20], focus: [20, 26] },
  Unterarme: { maintenance: [2, 4], normal: [8, 16], focus: [16, 24] },
  Quadrizeps: { maintenance: [4, 6], normal: [10, 18], focus: [18, 24], note: 'Gross, ermüdet stark.' },
  Beinbeuger: { maintenance: [4, 6], normal: [10, 18], focus: [18, 24], note: 'Gross, ermüdet stark.' },
  Gesäss: { maintenance: [4, 6], normal: [10, 18], focus: [18, 24], note: 'Gross, ermüdet stark.' },
  Hüfte: { maintenance: [2, 4], normal: [8, 16], focus: [16, 22] },
  Waden: { maintenance: [4, 6], normal: [12, 20], focus: [20, 28], note: 'Erholt sich schnell.' },
  Core: { maintenance: [2, 4], normal: [10, 18], focus: [18, 26], note: 'Erholt sich schnell.' },
}

/** Über diesem Wert ist kein Zusatznutzen mehr zu erwarten, für jeden Muskel. */
export const GLOBAL_UPPER_LIMIT = 30

/** Höchstens so viele Muskeln gleichzeitig im Fokus; die übrigen Richtung Erhalt. */
export const MAX_FOCUS_MUSCLES = 2

export type VolumeZone = 'below' | 'maintain' | 'grow' | 'focus' | 'over'

export const ZONE_LABEL: Record<VolumeZone, string> = {
  below: 'Unter Erhalt',
  maintain: 'Erhalt',
  grow: 'Aufbau',
  focus: 'Fokus',
  over: 'Zu viel',
}

/**
 * Stufe eines Wochenwerts: unter dem Erhaltsbereich «Unter Erhalt»; Werte zwischen zwei Bereichen
 * zählen zur unteren Stufe; über dem Fokusbereich (ohne Fokus: über Aufbau) oder über
 * GLOBAL_UPPER_LIMIT «Zu viel».
 */
export function zoneOf(sets: number, r: VolumeRange): VolumeZone {
  if (sets > GLOBAL_UPPER_LIMIT) return 'over'
  if (sets < r.maintenance[0]) return 'below'
  if (sets < r.normal[0]) return 'maintain'
  if (r.focus ? sets < r.focus[0] : sets <= r.normal[1]) return 'grow'
  if (r.focus && sets <= r.focus[1]) return 'focus'
  return 'over'
}
