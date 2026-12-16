import { t } from '../i18n'
import Anthropic from '@anthropic-ai/sdk'
import { getApiKey } from './apiKey'

/** Modell des Coachs (exakter Name, ohne Datumszusatz). */
export const COACH_MODEL = 'claude-opus-5-5'

/** Wird geworfen, wenn noch kein API-Schlüssel hinterlegt ist. */
export class MissingApiKeyError extends Error {
  constructor() {
    super(t('Kein API-Schlüssel hinterlegt'))
    this.name = 'MissingApiKeyError'
  }
}

/**
 * Erstellt den SDK-Client. Der Aufruf geht direkt aus dem Browser an die API:
 * gewollt, da persönliche App und der Schlüssel nur auf diesem Gerät liegt.
 */
export function createClient(): Anthropic {
  const apiKey = getApiKey()
  if (!apiKey) throw new MissingApiKeyError()
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true })
}

/** Verständliche deutsche Meldung zu einem Fehler beim Aufruf der API. */
export function coachErrorMessage(error: unknown): string {
  if (error instanceof MissingApiKeyError) return t('Kein API-Schlüssel hinterlegt')
  if (error instanceof Anthropic.APIUserAbortError) return t('Abgebrochen')
  if (error instanceof Anthropic.AuthenticationError) return t('API-Schlüssel ungültig')
  if (error instanceof Anthropic.RateLimitError) return t('Zu viele Anfragen, kurz warten')
  // Auch das Zeitlimit (APIConnectionTimeoutError) ist eine Verbindungsstörung.
  if (error instanceof Anthropic.APIConnectionError) return t('Keine Verbindung')
  if (error instanceof Anthropic.APIError) return `${t('Fehler')} ${error.status ?? ''}: ${error.message}`.replace(' :', ':')
  return t('Unbekannter Fehler')
}
