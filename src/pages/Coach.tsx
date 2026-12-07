import { useEffect, useRef, useState } from 'react'
import { Markdown } from '../coach/Markdown'
import { clearApiKey, getApiKey, setApiKey } from '../coach/apiKey'
import { coachErrorMessage } from '../coach/client'
import { askCoach, type CoachRequest } from '../coach/send'
import { useCoach } from '../coach/store'
import { Sheet } from '../components/Sheet'
import { ask } from '../dialogs'
import { uid } from '../utils'

/** Eingabe des API-Schlüssels mit kurzer Erklärung. */
function KeyForm({ hasKey, onDone, onCancel }: { hasKey: boolean; onDone: () => void; onCancel?: () => void }) {
  const [value, setValue] = useState('')
  const save = () => {
    if (!value.trim()) return
    setApiKey(value)
    onDone()
  }
  return (
    <form
      className="card coach-key"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <h2>{hasKey ? 'API-Schlüssel ändern' : 'Coach einrichten'}</h2>
      <p>
        Der Coach nutzt Claude von Anthropic. Dafür brauchst du einen API-Schlüssel, den du auf platform.claude.com
        erstellst.
      </p>
      <ul>
        <li>Der Schlüssel wird nur auf diesem Gerät gespeichert, nicht im Daten-Export.</li>
        <li>Jede Frage kostet einen kleinen Betrag, meist wenige Rappen.</li>
        <li>Was du schreibst, wird an Anthropic gesendet. Später gehören auch deine Trainingsdaten dazu.</li>
      </ul>
      <input
        type="password"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        placeholder="API-Schlüssel (sk-ant-…)"
        aria-label="API-Schlüssel"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button type="submit" className="btn-primary wide" disabled={!value.trim()}>
        Speichern
      </button>
      {onCancel && (
        <button type="button" className="text-btn wide" onClick={onCancel}>
          Abbrechen
        </button>
      )}
    </form>
  )
}

/** Tab «Coach»: Chat mit dem KI-Coach. */
export function Coach() {
  const lines = useCoach((s) => s.lines)
  const [hasKey, setHasKey] = useState(() => !!getApiKey())
  const [changingKey, setChangingKey] = useState(false)
  const [menu, setMenu] = useState(false)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [live, setLive] = useState('')
  const [error, setError] = useState<string | null>(null)
  const request = useRef<CoachRequest | null>(null)
  const area = useRef<HTMLTextAreaElement>(null)

  // Auto-Scroll ans Ende bei neuen Nachrichten und während die Antwort eintrifft.
  useEffect(() => {
    window.scrollTo({ top: document.documentElement.scrollHeight })
  }, [lines.length, live, busy, error])

  // Laufende Anfrage beim Verlassen der Seite abbrechen.
  useEffect(() => () => request.current?.abort(), [])

  const send = async () => {
    const text = input.trim()
    if (!text || busy) return
    const store = useCoach.getState()
    const userMessage = { role: 'user' as const, content: text }
    const history = [...store.messages, userMessage]
    setError(null)
    setLive('')
    setInput('')
    setBusy(true)
    store.addUser(userMessage, { id: uid(), role: 'user', text })
    try {
      const req = askCoach(history, setLive)
      request.current = req
      const { message, text: reply, note } = await req.done
      useCoach.getState().addReply(message, { id: uid(), role: 'assistant', text: reply, note })
    } catch (e) {
      // Nachricht zurücknehmen und ins Eingabefeld legen, damit nichts verloren geht.
      useCoach.getState().removeLastUser()
      setInput(text)
      const msg = coachErrorMessage(e)
      if (msg !== 'Abgebrochen') setError(msg)
    } finally {
      request.current = null
      setLive('')
      setBusy(false)
    }
  }

  const newChat = async () => {
    if (lines.length && !(await ask('Neues Gespräch beginnen? Der bisherige Verlauf wird gelöscht.', { confirmLabel: 'Neu beginnen', danger: true }))) return
    request.current?.abort()
    useCoach.getState().reset()
    setError(null)
  }

  const removeKey = async () => {
    if (!(await ask('API-Schlüssel von diesem Gerät löschen?', { confirmLabel: 'Löschen', danger: true }))) return
    request.current?.abort()
    clearApiKey()
    setHasKey(false)
    setChangingKey(false)
    setError(null)
  }

  const showKeyForm = !hasKey || changingKey

  return (
    <div className="page coach-page">
      <div className="page-head">
        <h1>Coach</h1>
        {hasKey && !showKeyForm && (
          <button className="icon-btn" aria-label="Coach-Optionen" onClick={() => setMenu(true)}>
            •••
          </button>
        )}
      </div>

      {showKeyForm ? (
        <KeyForm
          hasKey={hasKey}
          onDone={() => {
            setHasKey(true)
            setChangingKey(false)
            setError(null)
          }}
          onCancel={hasKey ? () => setChangingKey(false) : undefined}
        />
      ) : (
        <>
          <div className="chat">
            {lines.length === 0 && !busy && (
              <p className="chat-empty">Stell dem Coach eine Frage zu Training, Technik oder Aufbau.</p>
            )}
            {lines.map((l) => (
              <div key={l.id} className={`bubble ${l.role}`}>
                {l.role === 'assistant' ? l.text && <Markdown text={l.text} /> : <p>{l.text}</p>}
                {l.note && <small className="bubble-note">{l.note}</small>}
              </div>
            ))}
            {busy && (
              <div className="bubble assistant">
                {live ? <Markdown text={live} /> : <span className="typing">Der Coach schreibt …</span>}
              </div>
            )}
            {error && (
              <p className="chat-error" role="alert">
                {error}
              </p>
            )}
          </div>

          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault()
              void send()
            }}
          >
            <textarea
              ref={area}
              rows={1}
              placeholder="Frage an den Coach"
              aria-label="Nachricht"
              value={input}
              disabled={busy}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  void send()
                }
              }}
            />
            {busy ? (
              <button type="button" className="composer-btn stop" onClick={() => request.current?.abort()}>
                Abbrechen
              </button>
            ) : (
              <button type="submit" className="composer-btn" disabled={!input.trim()}>
                Senden
              </button>
            )}
          </form>
        </>
      )}

      {menu && (
        <Sheet
          onClose={() => setMenu(false)}
          actions={[
            { label: 'Neues Gespräch', onClick: () => void newChat() },
            { label: 'API-Schlüssel ändern', onClick: () => setChangingKey(true) },
            { label: 'API-Schlüssel löschen', danger: true, onClick: () => void removeKey() },
          ]}
        />
      )}
    </div>
  )
}
