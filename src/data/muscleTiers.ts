/**
 * Die Datenbank kennt pro Übung nur Haupt- und Nebenmuskeln (Nebenmuskeln alphabetisch, ohne
 * Gewichtung). Hier werden die Nebenmuskeln in zwei Stufen geteilt:
 *   sekundär = stark beteiligt, tertiär = nur leicht beteiligt.
 * Nebenmuskeln, die auch Hauptmuskel sind, fallen weg. Die übrigen werden nach typischer Beteiligung
 * je Hauptmuskel sortiert: die ersten zwei sind sekundär, der Rest tertiär. Muskeln aus TERTIARY_ONLY
 * sind höchstens tertiär und zählen nicht zu den ersten zwei.
 * Beispiel Schrägbankdrücken: Brust (primär), Schultern und Trizeps (sekundär).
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
  quadriceps: ['glutes', 'adductors', 'lower back', 'hamstrings', 'abductors', 'abdominals', 'calves'],
  hamstrings: ['glutes', 'lower back', 'calves', 'adductors', 'forearms', 'quadriceps'],
  glutes: ['hamstrings', 'quadriceps', 'adductors', 'abductors', 'lower back', 'calves'],
  calves: ['quadriceps', 'hamstrings', 'glutes'],
  adductors: ['glutes', 'quadriceps', 'hamstrings', 'abductors'],
  abductors: ['glutes', 'quadriceps', 'hamstrings'],
  abdominals: ['lower back', 'shoulders', 'chest', 'quadriceps', 'forearms'],
  neck: ['traps', 'shoulders'],
}

/** Diese Muskeln sind bei diesem Hauptmuskel höchstens tertiär. */
const TERTIARY_ONLY: Record<string, string[]> = {
  quadriceps: ['hamstrings', 'calves'],
  glutes: ['calves'],
  chest: ['biceps', 'lats', 'abdominals'],
  triceps: ['forearms', 'lats'],
}

/** Eigene Schulter-Schlüssel gelten beim Sortieren wie «shoulders» (als Haupt- und als Nebenmuskel). */
const RANK_ALIAS: Record<string, string> = {
  'delt-front': 'shoulders',
  'delt-side': 'shoulders',
  'delt-rear': 'shoulders',
}

/** Reihenfolge, wenn für den Hauptmuskel nichts hinterlegt ist oder ein Muskel dort fehlt. */
const FALLBACK = [
  'shoulders', 'triceps', 'biceps', 'glutes', 'hamstrings', 'quadriceps', 'lats', 'chest', 'middle back',
  'lower back', 'traps', 'abdominals', 'forearms', 'calves', 'adductors', 'abductors', 'neck', 'rotator cuff',
]

/** Von Hand festgelegte Stufen einzelner Übungen (Übungs-ID → sekundär/tertiär). */
const OVERRIDES: Record<string, { secondary: string[]; tertiary: string[] }> = {}

/** Teilt die Nebenmuskeln einer Übung in sekundär und tertiär. */
export function splitSecondary(id: string, primary: string[], secondary: string[]) {
  const o = OVERRIDES[id]
  if (o) return o
  const rank = (muscle: string) => {
    const m = RANK_ALIAS[muscle] ?? muscle
    for (const p of primary) {
      const i = HELPERS[RANK_ALIAS[p] ?? p]?.indexOf(m) ?? -1
      if (i >= 0) return i
    }
    const f = FALLBACK.indexOf(m)
    // Unbekannte Schlüssel ganz hinten.
    return 100 + (f >= 0 ? f : FALLBACK.length)
  }
  const forced = new Set(primary.flatMap((p) => TERTIARY_ONLY[p] ?? []))
  const rest = [...new Set(secondary)].filter((m) => !primary.includes(m))
  const sorted = rest.filter((m) => !forced.has(m)).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
  return {
    secondary: sorted.slice(0, 2),
    tertiary: [...sorted.slice(2), ...rest.filter((m) => forced.has(m)).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))],
  }
}
