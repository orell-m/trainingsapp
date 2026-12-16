import { readStoredSettings } from '../settings'
import { en } from './en'

// Die Sprache wird einmal beim Start gelesen; beim Umschalten lädt die App neu.
// So dürfen auch Konstanten auf Modulebene (Listen, Datumsformate) übersetzt sein.

export const LANG = readStoredSettings().language
export const LOCALE = LANG === 'en' ? 'en-GB' : 'de-CH'

if (typeof document !== 'undefined') document.documentElement.lang = LANG

/**
 * Übersetzt einen Text. Der deutsche Text ist der Schlüssel; Platzhalter stehen als {name}.
 * `npm run lint` prüft, dass jeder Schlüssel in en.ts vorkommt.
 */
export function t(text: string, params?: Record<string, string | number>): string {
  const out = (LANG === 'en' && en[text]) || text
  return params ? out.replace(/\{(\w+)\}/g, (m, key) => String(params[key] ?? m)) : out
}

/** Wählt zwischen Einzahl- und Mehrzahltext; {n} wird durch die Anzahl ersetzt. */
export const plural = (n: number, one: string, other: string) => (n === 1 ? one : other).replace('{n}', String(n))
