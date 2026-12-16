import { t } from '../i18n'
/**
 * Richtwerte für effektive Sätze pro Muskelgruppe und Woche, gezählt wie in profileStats.ts:
 * Hauptmuskel 1, stark beteiligter Nebenmuskel 0.5, leicht beteiligter (von Hand geprüft) 0.25,
 * pro Training höchstens 10 Sätze voll. Gilt für Arbeitssätze nahe am Muskelversagen und etwa drei
 * Jahre Trainingserfahrung; Startwerte, mit eigenen Daten zu kalibrieren. Von Hand gepflegt.
 *
 * Quellen:
 * - Pelland et al. 2025 (Meta-Regression, 67 Studien): indirekte Sätze halb gezählt sagen das
 *   Wachstum am besten vorher; 10–20 Sätze pro Woche liefern den Grossteil des Effekts.
 * - Remmert et al. 2026: über ca. 31 Sätze pro Woche bzw. ca. 11 pro Training kein Zusatznutzen
 *   mehr nachweisbar.
 * - Bickel et al. 2011: Ein Neuntel des Aufbauvolumens erhielt die Muskelmasse (Erhalt ab ca. 3).
 * - Kubo et al. 2019: Kniebeugen lassen die Beinbeuger nicht wachsen.
 *
 * Am besten belegt sind die Werte für Quadrizeps, Bizeps und Trizeps. Die übrigen, besonders
 * Schultern, Waden, Unterarme, Trapez und Core, sind daraus abgeleitet (Extrapolation).
 */

export interface VolumeRange {
  /** Bereich für den Erhalt der Muskelmasse; darunter kann Masse verloren gehen. Untergrenze 0: nie «Unter Erhalt». */
  maintenance: [number, number]
  /** Bereich für gutes Wachstum in einem Ganzkörperprogramm. */
  normal: [number, number]
  /** Bereich für einen priorisierten Muskel; null = nicht als Fokus vorgesehen. */
  focus: [number, number] | null
  /** Hinweis zum Muskel (indirekte Arbeit, Übungswahl, Ermüdung). */
  note?: string
}

/** Muskelgruppe der App → Richtwerte. Hüfte enthält nur noch die Adduktoren; Nacken hat keine Stufen. */
export const VOLUME_LANDMARKS: Record<string, VolumeRange> = {
  Brust: { maintenance: [3, 6], normal: [10, 18], focus: [18, 26] },
  Latissimus: { maintenance: [4, 6], normal: [10, 20], focus: [20, 28] },
  'Oberer Rücken': { maintenance: [4, 6], normal: [10, 20], focus: [20, 28] },
  Trapez: {
    maintenance: [0, 3],
    normal: [4, 12],
    focus: [12, 18],
    note: t('Meist durch Rudern und Kreuzheben abgedeckt.'),
  },
  'Unterer Rücken': {
    maintenance: [2, 4],
    normal: [6, 12],
    focus: null,
    note: t('Hohe Gesamtermüdung durch Kreuzheben und Kniebeugen, deshalb nicht als Fokus vorgesehen.'),
  },
  'Vordere Schulter': {
    maintenance: [0, 2],
    normal: [6, 12],
    focus: [12, 18],
    note: t('Bei viel Drücken meist keine Direktarbeit nötig.'),
  },
  'Seitliche Schulter': {
    maintenance: [3, 6],
    normal: [10, 20],
    focus: [20, 28],
    note: t('Erhält kaum indirekte Arbeit, fast nur Seitheben zählt.'),
  },
  'Hintere Schulter': { maintenance: [2, 4], normal: [6, 14], focus: [14, 22], note: t('Rudern zählt bereits halb.') },
  Bizeps: { maintenance: [3, 5], normal: [10, 18], focus: [18, 26] },
  Trizeps: {
    maintenance: [3, 5],
    normal: [10, 18],
    focus: [18, 26],
    note: t('Drückübungen zählen halb. Mindestens eine Überkopfübung pro Woche für den langen Kopf.'),
  },
  Unterarme: { maintenance: [0, 2], normal: [4, 10], focus: [10, 16] },
  Quadrizeps: { maintenance: [4, 6], normal: [10, 18], focus: [18, 26], note: t('Gross, ermüdet stark.') },
  Beinbeuger: {
    maintenance: [3, 6],
    normal: [8, 16],
    focus: [16, 22],
    note: t('Kniebeugen und Beinpresse zählen nicht. Beinbeuger sitzend bevorzugen.'),
  },
  Gesäss: { maintenance: [3, 6], normal: [8, 16], focus: [16, 24], note: t('Tiefe Kniebeugen zählen halb.') },
  Hüfte: { maintenance: [2, 4], normal: [8, 16], focus: [16, 22] },
  Waden: { maintenance: [3, 6], normal: [8, 16], focus: [16, 24] },
  Core: { maintenance: [0, 3], normal: [4, 12], focus: [12, 16] },
}

/** Über diesem Wert ist kein Zusatznutzen mehr nachweisbar (Remmert et al. 2026), für jeden Muskel. */
export const GLOBAL_UPPER_LIMIT = 30

/** Höchstens so viele Muskeln gleichzeitig im Fokus; die übrigen Richtung Erhalt. */
export const MAX_FOCUS_MUSCLES = 2

export type VolumeZone = 'below' | 'maintain' | 'grow' | 'focus' | 'over'

export const ZONE_LABEL: Record<VolumeZone, string> = {
  below: t('Unter Erhalt'),
  maintain: t('Erhalt'),
  grow: t('Aufbau'),
  focus: t('Fokus'),
  over: t('Zu viel'),
}

/**
 * Stufe eines Wochenwerts: unter dem Erhaltsbereich «Unter Erhalt» (bei Untergrenze 0 nie); Werte
 * zwischen zwei Bereichen zählen zur unteren Stufe; über dem Fokusbereich (ohne Fokus: über Aufbau)
 * oder über GLOBAL_UPPER_LIMIT «Zu viel».
 */
export function zoneOf(sets: number, r: VolumeRange): VolumeZone {
  if (sets > GLOBAL_UPPER_LIMIT) return 'over'
  if (sets < r.maintenance[0]) return 'below'
  if (sets < r.normal[0]) return 'maintain'
  if (r.focus ? sets < r.focus[0] : sets <= r.normal[1]) return 'grow'
  if (r.focus && sets <= r.focus[1]) return 'focus'
  return 'over'
}
