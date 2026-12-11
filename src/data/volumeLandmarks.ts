/**
 * Richtwerte für harte Sätze pro Muskelgruppe und Woche (Renaissance Periodization, «Volume
 * Landmarks»; Praxis-Richtwerte für Fortgeschrittene, keine Studiendaten pro Muskel). RP meint
 * direkte Sätze, die indirekte Arbeit aus Grundübungen ist in den Bereichen schon eingerechnet.
 * Die App zählt stark beteiligte Nebenmuskeln aber halb (siehe profileStats.ts). Dadurch liegen vor
 * allem Trizeps, Bizeps, Schultern und Gesäss etwas höher als bei RP gemeint; Werte bei Bedarf
 * anpassen. Von Hand gepflegt.
 */

export interface VolumeRange {
  /** Untergrenze für den Erhalt der Muskelmasse. */
  maintenance: number
  /** Bereich für gutes Wachstum in einem Ganzkörperprogramm. */
  normal: [number, number]
  /** Bereich für einen priorisierten Muskel; null = nicht als Fokus vorgesehen. */
  focus: [number, number] | null
  /** Eigene Schätzung statt RP-Wert. */
  estimated?: boolean
}

/** Muskelgruppe der App → Richtwerte. Gruppen ohne Eintrag (Hüfte, Nacken) haben keine Stufen. */
export const VOLUME_LANDMARKS: Record<string, VolumeRange> = {
  Brust: { maintenance: 8, normal: [12, 20], focus: [20, 22] },
  Latissimus: { maintenance: 4, normal: [8, 12], focus: [12, 16], estimated: true },
  'Oberer Rücken': { maintenance: 4, normal: [6, 10], focus: [10, 14], estimated: true },
  Trapez: { maintenance: 0, normal: [0, 12], focus: [12, 20] },
  'Unterer Rücken': { maintenance: 0, normal: [0, 6], focus: null, estimated: true },
  'Vordere Schulter': { maintenance: 0, normal: [0, 8], focus: [8, 12] },
  'Seitliche Schulter': { maintenance: 6, normal: [16, 22], focus: [22, 26] },
  'Hintere Schulter': { maintenance: 0, normal: [6, 16], focus: [16, 22], estimated: true },
  Bizeps: { maintenance: 0, normal: [14, 20], focus: [20, 26] },
  Trizeps: { maintenance: 0, normal: [10, 14], focus: [14, 18] },
  Unterarme: { maintenance: 0, normal: [4, 12], focus: [12, 20] },
  Quadrizeps: { maintenance: 6, normal: [12, 18], focus: [18, 20] },
  Beinbeuger: { maintenance: 4, normal: [10, 16], focus: [16, 20] },
  Gesäss: { maintenance: 0, normal: [4, 12], focus: [12, 16] },
  Waden: { maintenance: 6, normal: [12, 16], focus: [16, 20] },
  Core: { maintenance: 0, normal: [16, 20], focus: [20, 25] },
}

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
 * Stufe eines Wochenwerts. Werte zwischen zwei Bereichen zählen zur unteren Stufe. Beginnt
 * «Aufbau» schon bei 0 (Muskel bekommt viel indirekt mit), gelten 0 Sätze als Erhalt.
 */
export function zoneOf(sets: number, r: VolumeRange): VolumeZone {
  if (sets < r.maintenance) return 'below'
  if (sets < r.normal[0] || sets <= 0) return 'maintain'
  if (r.focus ? sets < r.focus[0] : sets <= r.normal[1]) return 'grow'
  if (r.focus && sets <= r.focus[1]) return 'focus'
  return 'over'
}
