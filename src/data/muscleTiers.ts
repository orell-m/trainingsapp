/**
 * Die Datenbank kennt pro Übung nur Haupt- und Nebenmuskeln (Nebenmuskeln alphabetisch, ohne
 * Gewichtung). Hier werden die Nebenmuskeln in zwei Stufen geteilt:
 *   sekundär = stark beteiligt, tertiär = nur leicht beteiligt.
 * Reihenfolge nach typischer Beteiligung je Hauptmuskel, die vordere Hälfte ist sekundär, der Rest
 * tertiär. Beispiel Schrägbankdrücken: Brust (primär), Schultern (sekundär), Trizeps (tertiär).
 * Einzelne Übungen lassen sich in OVERRIDES von Hand festlegen.
 */

/** Hilfsmuskeln je Hauptmuskel, vom wichtigsten zum unwichtigsten. */
const HELPERS: Record<string, string[]> = {
  chest: ['shoulders', 'triceps', 'biceps', 'lats', 'abdominals'],
  shoulders: ['triceps', 'traps', 'chest', 'middle back', 'biceps', 'forearms'],
  triceps: ['shoulders', 'chest', 'forearms', 'lats'],
  biceps: ['forearms', 'lats', 'middle back', 'shoulders'],
  forearms: ['biceps', 'triceps', 'shoulders'],
  lats: ['biceps', 'middle back', 'shoulders', 'traps', 'forearms', 'triceps', 'chest'],
  'middle back': ['lats', 'biceps', 'shoulders', 'traps', 'lower back', 'forearms'],
  traps: ['shoulders', 'middle back', 'forearms', 'lower back', 'biceps'],
  'lower back': ['glutes', 'hamstrings', 'traps', 'middle back', 'lats', 'forearms', 'quadriceps', 'calves'],
  quadriceps: ['glutes', 'hamstrings', 'calves', 'lower back', 'adductors', 'abductors', 'abdominals'],
  hamstrings: ['glutes', 'lower back', 'calves', 'adductors', 'forearms', 'quadriceps'],
  glutes: ['hamstrings', 'quadriceps', 'adductors', 'abductors', 'lower back', 'calves'],
  calves: ['quadriceps', 'hamstrings', 'glutes'],
  adductors: ['glutes', 'quadriceps', 'hamstrings', 'abductors'],
  abductors: ['glutes', 'quadriceps', 'hamstrings'],
  abdominals: ['lower back', 'shoulders', 'chest', 'quadriceps', 'forearms'],
  neck: ['traps', 'shoulders'],
}

/** Reihenfolge, wenn für den Hauptmuskel nichts hinterlegt ist oder ein Muskel dort fehlt. */
const FALLBACK = [
  'shoulders', 'triceps', 'biceps', 'glutes', 'hamstrings', 'quadriceps', 'lats', 'chest', 'middle back',
  'lower back', 'traps', 'abdominals', 'forearms', 'calves', 'adductors', 'abductors', 'neck',
]

/** Von Hand festgelegte Stufen einzelner Übungen (Übungs-ID → sekundär/tertiär). */
const OVERRIDES: Record<string, { secondary: string[]; tertiary: string[] }> = {}

/** Teilt die Nebenmuskeln einer Übung in sekundär und tertiär. */
export function splitSecondary(id: string, primary: string[], secondary: string[]) {
  const o = OVERRIDES[id]
  if (o) return o
  const rank = (m: string) => {
    for (const p of primary) {
      const i = HELPERS[p]?.indexOf(m) ?? -1
      if (i >= 0) return i
    }
    return 100 + FALLBACK.indexOf(m)
  }
  const sorted = [...secondary].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
  const n = Math.ceil(sorted.length / 2)
  return { secondary: sorted.slice(0, n), tertiary: sorted.slice(n) }
}
