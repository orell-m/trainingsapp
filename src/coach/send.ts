import { t } from '../i18n'
import Anthropic from '@anthropic-ai/sdk'
import { useStore } from '../store'
import { createClient, COACH_MODEL } from './client'
import { COACH_INSTRUCTIONS } from './prompt'
import { useCoach, type CoachMessage } from './store'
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
 * Verlauf ohne thinking-Blöcke. Sie gelten nur, solange Systemprompt, Werkzeuge und frühere Nachrichten
 * unverändert sind; z. B. nach einem App-Update lehnt die API sie sonst mit Fehler 400 ab.
 */
const withoutThinking = (messages: CoachMessage[]): CoachMessage[] =>
  messages.flatMap((m): CoachMessage[] => {
    // Nur Antworten des Modells enthalten thinking-Blöcke.
    if (m.role !== 'assistant' || typeof m.content === 'string') return [m]
    const content = m.content.filter((b) => b.type !== 'thinking' && b.type !== 'redacted_thinking')
    return content.length ? [{ ...m, content }] : []
  })

const isThinkingError = (e: unknown) =>
  e instanceof Anthropic.BadRequestError && /thinking/.test(e.message) && /signature|different conversation/.test(e.message)

/**
 * Antwortblöcke, die in den Verlauf dürfen: tool_use nur, wenn es auch ausgeführt wird (sonst bliebe es
 * ohne Ergebnis, und jede weitere Anfrage schlüge fehl); vor einem Modellwechsel (fallback) weder
 * tool_use noch thinking.
 */
function keptBlocks(content: Block[], stopReason: string | null): Block[] {
  const fallbackAt = content.map((b) => b.type).lastIndexOf('fallback')
  return content.filter((b, i) => {
    if (b.type === 'tool_use') return stopReason === 'tool_use' && i > fallbackAt
    if (b.type === 'thinking' || b.type === 'redacted_thinking') return fallbackAt === -1 || i > fallbackAt
    return true
  })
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
    let history = [...messages]
    let repaired = false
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
      let response: Anthropic.Beta.BetaMessage
      try {
        response = await stream.finalMessage()
      } catch (e) {
        if (repaired || !isThinkingError(e)) throw e
        // Einmal ohne die alten thinking-Blöcke wiederholen und den gespeicherten Verlauf ebenso bereinigen.
        repaired = true
        history = withoutThinking(history)
        useCoach.getState().replaceMessages(withoutThinking(useCoach.getState().messages))
        round--
        continue
      }

      // Antwort unverändert anhängen (auch thinking-Blöcke), ausser Blöcken, die die API später ablehnen würde.
      const content = keptBlocks(response.content, response.stop_reason)
      const reply: CoachMessage | null = content.length ? { role: 'assistant', content } : null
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
      const uses = content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use')
      if (!uses.length) break
      onStatus(uses.map((u) => toolLabel(u.name, u.input)).join(' · '))
      const toolMessage: CoachMessage = { role: 'user', content: uses.map(runToolBlock) }
      history.push(toolMessage)
      added.push(toolMessage)
    }
    if (!texts.length) note ??= t('Die Antwort war leer')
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
