import type Anthropic from '@anthropic-ai/sdk'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** Nachricht im API-Format. Antworten des Modells werden als vollständiges `content` gespeichert. */
export type CoachMessage = Anthropic.Beta.BetaMessageParam

/** Eine Zeile der Chat-Anzeige (nur Text; der Verlauf für die API steht in `messages`). */
export interface ChatLine {
  id: string
  role: 'user' | 'assistant'
  /** 'weekly': Zwischenzeile des automatischen Wochenrückblicks (die echte Auftrags-Nachricht steht nur in `messages`). */
  kind?: 'weekly'
  text: string
  /** Hinweis unter der Blase, z. B. bei abgeschnittener oder abgelehnter Antwort. */
  note?: string
}

/** Letzter Versuch eines Wochenrückblicks, der noch nicht geklappt hat. */
export interface WeeklyFail {
  due: number
  /** Automatische und manuelle Versuche für diesen Termin. */
  attempts: number
  /** Zeitpunkt des letzten Versuchs bzw. Fehlers. */
  at: number
  /** Frühestens nach so vielen Millisekunden automatisch erneut; null: nur noch von Hand. */
  wait: number | null
  /** Ursache für die Anzeige; leer, solange der Versuch läuft (oder die App dabei beendet wurde). */
  message: string
}

interface CoachState {
  /** Verlauf, der unverändert an die API geschickt wird. */
  messages: CoachMessage[]
  /** Anzeige-Liste für die Blasen. */
  lines: ChatLine[]
  /** Datenübersicht dieses Gesprächs. Wird beim ersten Senden gebaut und danach nicht mehr verändert (Cache). */
  context: string | null
  setContext: (context: string) => void
  addUser: (message: CoachMessage, line: ChatLine) => void
  /** Neue API-Nachrichten einer Antwort (Antworten und Werkzeug-Ergebnisse); leer bei einer Ablehnung ohne Inhalt. */
  addReply: (messages: CoachMessage[], line: ChatLine) => void
  /** Nimmt die letzte Nutzernachricht zurück (nach Fehler oder Abbruch). */
  removeLastUser: () => void
  reset: () => void
  /** Mitteilung vom Coach, die noch nicht angesehen wurde (Wochenrückblick). */
  unread: boolean
  /** Termin (Sonntag 09:00) des letzten erstellten Wochenrückblicks; 0: noch keiner. */
  weeklyDue: number
  /** Hängt Auftrag und Bericht an, aktualisiert die Datenübersicht des Gesprächs und markiert als ungelesen. */
  addWeekly: (messages: CoachMessage[], lines: ChatLine[], context: string, due: number) => void
  setWeeklyDue: (due: number) => void
  markRead: () => void
  weeklyFail: WeeklyFail | null
  setWeeklyFail: (weeklyFail: WeeklyFail | null) => void
  /** Ersetzt den Verlauf, z. B. ohne die thinking-Blöcke (siehe withoutThinking in send.ts). */
  replaceMessages: (messages: CoachMessage[]) => void
}

// Eigener Store, nicht im Hauptstore «trainingsapp» und nicht im Daten-Export.
export const useCoach = create<CoachState>()(
  persist(
    (set) => ({
      messages: [],
      lines: [],
      context: null,
      unread: false,
      weeklyDue: 0,
      weeklyFail: null,
      setContext: (context) => set({ context }),
      addUser: (message, line) => set((s) => ({ messages: [...s.messages, message], lines: [...s.lines, line] })),
      addReply: (messages, line) => set((s) => ({ messages: [...s.messages, ...messages], lines: [...s.lines, line] })),
      removeLastUser: () =>
        set((s) => {
          const messages = s.messages.slice(0, -1)
          // Ohne Nachrichten gibt es kein laufendes Gespräch mehr: die Übersicht wird neu gebaut.
          return { messages, lines: s.lines.slice(0, -1), context: messages.length ? s.context : null }
        }),
      reset: () => set({ messages: [], lines: [], context: null, unread: false }),
      addWeekly: (messages, lines, context, due) =>
        set((s) => ({ messages: [...s.messages, ...messages], lines: [...s.lines, ...lines], context, unread: true, weeklyDue: due, weeklyFail: null })),
      setWeeklyFail: (weeklyFail) => set({ weeklyFail }),
      replaceMessages: (messages) => set({ messages }),
      setWeeklyDue: (weeklyDue) => set({ weeklyDue }),
      markRead: () => set({ unread: false }),
    }),
    { name: 'trainingsapp-coach', version: 2 },
  ),
)
