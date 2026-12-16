import { t } from '../i18n'
import Anthropic from '@anthropic-ai/sdk'
import { useStore } from '../store'
import { createClient, COACH_MODEL } from './client'
import { COACH_INSTRUCTIONS } from './prompt'
import type { CoachMessage } from './store'
import { COACH_TOOLS, runTool, toolLabel } from './tools'

/** Höchstens so viele Runden (Anfrage → Werkzeuge → Anfrage) pro Frage. */
const MAX_ROUNDS = 10

/** Ergebnis einer Frage: alle neuen API-Nachrichten und der anzuzeigende Text. */
interface CoachReply {
  /** In dieser Reihenfolge an den Verlauf anhängen: Antworten und tool_result-Nachrichten. */
  messages: CoachMessage[]
  text: string
  note?: string
}

/** Laufende Anfrage: Antwort abwarten oder abbrechen. */
export interface CoachRequest {
  done: Promise<CoachReply>
  abort: () => void
}

interface Callbacks {
  /** Bisheriger Antworttext (über alle Runden). */
  onText: (text: string) => void
  /** Statuszeile während Werkzeugen; null blendet sie aus. */
  onStatus: (status: string | null) => void
}

type Block = Anthropic.Beta.BetaContentBlock

/** Text der Antwort: nur die Textblöcke (thinking-Blöcke werden nicht angezeigt). */
const textOf = (content: Block[]) =>
  content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text' && !!b.text)
    .map((b) => b.text)
    .join('\n\n')

/** Führt einen tool_use-Block aus. Fehler gehen als tool_result mit is_error zurück ans Modell. */
function runToolBlock(block: Anthropic.Beta.BetaToolUseBlock): Anthropic.Beta.BetaToolResultBlockParam {
  try {
    const content = runTool(block.name, block.input, useStore.getState())
    return { type: 'tool_result', tool_use_id: block.id, content }
  } catch (e) {
    const content = e instanceof Error ? e.message : t('Unbekannter Fehler im Werkzeug.')
    return { type: 'tool_result', tool_use_id: block.id, content, is_error: true }
  }
}

/**
 * Schickt den Verlauf an den Coach und streamt die Antwort. Verlangt das Modell Werkzeuge, werden sie
 * ausgeführt und alle Ergebnisse in einer user-Nachricht zurückgeschickt (bis MAX_ROUNDS Runden).
 * Wirft bei Fehlern (siehe coachErrorMessage), auch bei Abbruch.
 */
export function askCoach(messages: CoachMessage[], context: string, { onText, onStatus }: Callbacks): CoachRequest {
  const client = createClient()
  let current: { abort: () => void } | null = null
  let aborted = false

  const run = async (): Promise<CoachReply> => {
    const history = [...messages]
    const added: CoachMessage[] = []
    const texts: string[] = []
    let note: string | undefined

    for (let round = 1; round <= MAX_ROUNDS; round++) {
      if (aborted) throw new Anthropic.APIUserAbortError()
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
        tools: COACH_TOOLS,
        // In der letzten erlaubten Runde keine Werkzeuge mehr, damit der Verlauf nicht mit offenen tool_use endet.
        ...(round === MAX_ROUNDS ? { tool_choice: { type: 'none' as const } } : {}),
        messages: history,
      })
      current = stream
      stream.on('text', (_delta, snapshot) => {
        onStatus(null)
        onText([...texts, snapshot].join('\n\n'))
      })
      const response = await stream.finalMessage()

      // Antwort vollständig und unverändert anhängen (auch thinking-Blöcke).
      const reply: CoachMessage | null = response.content.length ? { role: 'assistant', content: response.content } : null
      if (reply) {
        history.push(reply)
        added.push(reply)
      }
      const text = textOf(response.content)
      if (text) texts.push(text)

      if (response.stop_reason === 'refusal') note = t('Der Coach kann darauf nicht antworten')
      else if (response.stop_reason === 'max_tokens') note = t('Die Antwort wurde abgeschnitten (Längenlimit erreicht)')
      if (response.stop_reason !== 'tool_use') break

      // Alle Werkzeuge dieser Runde ausführen, alle Ergebnisse in EINER user-Nachricht zurück.
      const uses = response.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use')
      onStatus(uses.map((u) => toolLabel(u.name, u.input)).join(' · '))
      const toolMessage: CoachMessage = { role: 'user', content: uses.map(runToolBlock) }
      history.push(toolMessage)
      added.push(toolMessage)
    }
    return { messages: added, text: texts.join('\n\n'), note }
  }

  const done = run().finally(() => onStatus(null))
  return {
    done,
    abort: () => {
      aborted = true
      current?.abort()
    },
  }
}
