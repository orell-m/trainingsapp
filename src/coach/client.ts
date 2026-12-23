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

/** Die Anfrage ging durch, aber es kam kein Text zurück; die Meldung nennt den Grund. */
export class CoachReplyError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CoachReplyError'
  }
}

/**
 * Lohnt sich ein automatischer neuer Versuch? 'connection': Verbindung abgebrochen (z. B. App im Hintergrund),
 * 'server': vorübergehende Störung bei der API, null: gleiche Anfrage würde wieder scheitern.
 */
export function transientError(error: unknown): 'connection' | 'server' | null {
  if (error instanceof Anthropic.APIUserAbortError) return null
  if (error instanceof Anthropic.APIConnectionError) return 'connection'
  if (error instanceof Anthropic.APIError)
    // Ohne Status: Fehlermeldung mitten im Stream (z. B. Überlastung).
    return error.status === undefined || error.status === 429 || error.status >= 500 ? 'server' : null
  // Bricht die Verbindung während des Streams ab, wirft das SDK nur einen AnthropicError.
  return error instanceof Anthropic.AnthropicError ? 'connection' : null
}

/** Text der API zum Fehler (error.message enthält sonst das ganze JSON). */
function apiDetail(error: InstanceType<typeof Anthropic.APIError>): string {
  const body = error.error as { error?: { message?: unknown } } | undefined
  return typeof body?.error?.message === 'string' ? body.error.message : error.message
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
  if (error instanceof CoachReplyError) return error.message
  if (error instanceof Anthropic.APIError)
    return `${t('Fehler')} ${error.status ?? ''}: ${apiDetail(error)}`.replace(' :', ':')
  const detail = error instanceof Error ? error.message : String(error)
  if (error instanceof Anthropic.AnthropicError) return `${t('Verbindung unterbrochen')} (${detail})`
  return `${t('Unbekannter Fehler')}: ${detail}`
}
