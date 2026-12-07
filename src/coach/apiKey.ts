/**
 * API-Schlüssel für den Coach. Liegt bewusst nur hier in localStorage und nicht im zustand-Store
 * «trainingsapp», damit er nie im Daten-Export (backup.ts) oder in einer Sicherung landet.
 */
const KEY = 'trainingsapp-coach-key'

export function getApiKey(): string | null {
  try {
    return localStorage.getItem(KEY)?.trim() || null
  } catch {
    return null
  }
}

export function setApiKey(key: string) {
  const trimmed = key.trim()
  if (!trimmed) {
    clearApiKey()
    return
  }
  localStorage.setItem(KEY, trimmed)
}

export function clearApiKey() {
  localStorage.removeItem(KEY)
}
