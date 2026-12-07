import { createClient, COACH_MODEL } from './client'
import { COACH_INSTRUCTIONS } from './prompt'
import type { CoachMessage } from './store'

/** Laufende Anfrage: Antwort abwarten oder abbrechen. */
export interface CoachRequest {
  done: Promise<{ message: CoachMessage | null; text: string; note?: string }>
  abort: () => void
}

/** Text der Antwort: nur die Textblöcke (thinking-Blöcke werden nicht angezeigt). */
const textOf = (content: { type: string; text?: string }[]) =>
  content
    .filter((b) => b.type === 'text' && b.text)
    .map((b) => b.text)
    .join('\n\n')

/**
 * Schickt den Verlauf an den Coach und streamt die Antwort. `onText` bekommt den bisherigen Text.
 * Wirft bei Fehlern (siehe coachErrorMessage), auch bei Abbruch.
 */
export function askCoach(messages: CoachMessage[], context: string, onText: (text: string) => void): CoachRequest {
  const client = createClient()
  const stream = client.beta.messages.stream({
    model: COACH_MODEL,
    max_tokens: 16000,
    output_config: { effort: 'medium' },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    cache_control: { type: 'ephemeral' },
    // Zwei Blöcke: feste Anweisungen, dann die Datenübersicht (bleibt im Gespräch gleich, damit der Cache greift).
    system: [
      { type: 'text', text: COACH_INSTRUCTIONS },
      { type: 'text', text: context },
    ],
    messages,
  })
  stream.on('text', (_delta, snapshot) => onText(snapshot))

  const done = stream.finalMessage().then((response) => {
    const text = textOf(response.content)
    let note: string | undefined
    if (response.stop_reason === 'refusal') note = 'Der Coach kann darauf nicht antworten'
    else if (response.stop_reason === 'max_tokens') note = 'Die Antwort wurde abgeschnitten (Längenlimit erreicht)'
    // Antwort vollständig und unverändert speichern. Ein leeres content würde die nächste Anfrage ablehnen lassen.
    const message: CoachMessage | null = response.content.length
      ? { role: 'assistant', content: response.content }
      : null
    return { message, text, note }
  })
  return { done, abort: () => stream.abort() }
}
