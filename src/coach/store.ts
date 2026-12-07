import type Anthropic from '@anthropic-ai/sdk'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** Nachricht im API-Format. Antworten des Modells werden als vollständiges `content` gespeichert. */
export type CoachMessage = Anthropic.Beta.BetaMessageParam

/** Eine Zeile der Chat-Anzeige (nur Text; der Verlauf für die API steht in `messages`). */
export interface ChatLine {
  id: string
  role: 'user' | 'assistant'
  text: string
  /** Hinweis unter der Blase, z. B. bei abgeschnittener oder abgelehnter Antwort. */
  note?: string
}

interface CoachState {
  /** Verlauf, der unverändert an die API geschickt wird. */
  messages: CoachMessage[]
  /** Anzeige-Liste für die Blasen. */
  lines: ChatLine[]
  addUser: (message: CoachMessage, line: ChatLine) => void
  /** `message` ist null, wenn die Antwort keinen Inhalt hat (z. B. bei einer Ablehnung). */
  addReply: (message: CoachMessage | null, line: ChatLine) => void
  /** Nimmt die letzte Nutzernachricht zurück (nach Fehler oder Abbruch). */
  removeLastUser: () => void
  reset: () => void
}

// Eigener Store, nicht im Hauptstore «trainingsapp» und nicht im Daten-Export.
export const useCoach = create<CoachState>()(
  persist(
    (set) => ({
      messages: [],
      lines: [],
      addUser: (message, line) => set((s) => ({ messages: [...s.messages, message], lines: [...s.lines, line] })),
      addReply: (message, line) =>
        set((s) => ({ messages: message ? [...s.messages, message] : s.messages, lines: [...s.lines, line] })),
      removeLastUser: () =>
        set((s) => ({ messages: s.messages.slice(0, -1), lines: s.lines.slice(0, -1) })),
      reset: () => set({ messages: [], lines: [] }),
    }),
    { name: 'trainingsapp-coach', version: 1 },
  ),
)
