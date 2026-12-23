import { t } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { Markdown } from '../coach/Markdown'
import { buildCoachContext } from '../coach/context'
import { clearApiKey, getApiKey, setApiKey } from '../coach/apiKey'
import { coachErrorMessage } from '../coach/client'
import { askCoach, type CoachRequest } from '../coach/send'
import { useCoach } from '../coach/store'
import { checkWeeklyReview, useCoachActivity } from '../coach/weekly'
import { Sheet } from '../components/Sheet'
import { ask } from '../dialogs'
import { useStore } from '../store'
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
      <h2>{hasKey ? t('API-Schlüssel ändern') : t('Coach einrichten')}</h2>
      <p>
        {t('Der Coach nutzt Claude von Anthropic. Dafür brauchst du einen API-Schlüssel, den du auf platform.claude.com erstellst.')}
      </p>
      <ul>
        <li>{t('Der Schlüssel wird nur auf diesem Gerät gespeichert, nicht im Daten-Export.')}</li>
        <li>{t('Jede Frage kostet einen kleinen Betrag, meist wenige Rappen.')}</li>
        <li>{t('Was du schreibst, wird an Anthropic gesendet. Später gehören auch deine Trainingsdaten dazu.')}</li>
      </ul>
      <input
        type="password"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        placeholder={t('API-Schlüssel (sk-ant-…)')}
        aria-label={t('API-Schlüssel')}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button type="submit" className="btn-primary wide" disabled={!value.trim()}>
        {t('Speichern')}
      </button>
      {onCancel && (
        <button type="button" className="text-btn wide" onClick={onCancel}>
          {t('Abbrechen')}
        </button>
      )}
    </form>
  )
}

/** Tab «Coach»: Chat mit dem KI-Coach. */
/**
 * Text, den der Coach sieht: im laufenden Gespräch der gespeicherte (bleibt für den Cache unverändert),
 * sonst eine frisch gebaute Übersicht.
 */
function currentContext() {
  const { messages, context } = useCoach.getState()
  return messages.length && context ? context : buildCoachContext(useStore.getState())
}

export function Coach() {
  const lines = useCoach((s) => s.lines)
  const [hasKey, setHasKey] = useState(() => !!getApiKey())
  const [changingKey, setChangingKey] = useState(false)
  const [menu, setMenu] = useState(false)
  const [dataText, setDataText] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [live, setLive] = useState('')
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const request = useRef<CoachRequest | null>(null)
  const unread = useCoach((s) => s.unread)
  const weekly = useCoachActivity((s) => s.weekly)
  const weeklyFail = useCoach((s) => s.weeklyFail)
  const weeklyError = weeklyFail?.message

  // Auto-Scroll ans Ende bei neuen Nachrichten und während die Antwort eintrifft.
  useEffect(() => {
    window.scrollTo({ top: document.documentElement.scrollHeight })
  }, [lines.length, live, busy, error, status, weekly, weeklyError])

  // Neuer Wochenrückblick: zum Bericht scrollen und als gelesen markieren (auch wenn er bei offener Seite eintrifft).
  // Steht nach dem Auto-Scroll, damit dieser Effekt zuletzt läuft.
  useEffect(() => {
    if (!unread) return
    const marks = document.querySelectorAll('[data-weekly]')
    marks[marks.length - 1]?.scrollIntoView({ block: 'start' })
    useCoach.getState().markRead()
  }, [unread])

  // Laufende Anfrage beim Verlassen der Seite abbrechen.
  useEffect(() => () => request.current?.abort(), [])

  const send = async () => {
    const text = input.trim()
    if (!text || busy || useCoachActivity.getState().weekly) return
    const store = useCoach.getState()
    const userMessage = { role: 'user' as const, content: text }
    const history = [...store.messages, userMessage]
    const context = currentContext()
    if (context !== store.context) store.setContext(context)
    setError(null)
    setLive('')
    setInput('')
    setBusy(true)
    useCoachActivity.setState({ sending: true })
    store.addUser(userMessage, { id: uid(), role: 'user', text })
    try {
      const req = askCoach(history, context, { onText: setLive, onStatus: setStatus })
      request.current = req
      const { messages, text: reply, note } = await req.done
      useCoach.getState().addReply(messages, { id: uid(), role: 'assistant', text: reply, note })
    } catch (e) {
      // Nachricht zurücknehmen und ins Eingabefeld legen, damit nichts verloren geht.
      useCoach.getState().removeLastUser()
      setInput(text)
      const msg = coachErrorMessage(e)
      if (msg !== t('Abgebrochen')) setError(msg)
    } finally {
      request.current = null
      useCoachActivity.setState({ sending: false })
      setLive('')
      setStatus(null)
      setBusy(false)
    }
  }

  const newChat = async () => {
    if (lines.length && !(await ask(t('Neues Gespräch beginnen? Der bisherige Verlauf wird gelöscht.'), { confirmLabel: t('Neu beginnen'), danger: true }))) return
    request.current?.abort()
    useCoach.getState().reset()
    setError(null)
  }

  const showData = () => setDataText(currentContext())

  const removeKey = async () => {
    if (!(await ask(t('API-Schlüssel von diesem Gerät löschen?'), { confirmLabel: t('Löschen'), danger: true }))) return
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
        <h1>{t('Coach')}</h1>
        {!showKeyForm && (
          <button className="icon-btn" aria-label={t('Coach-Optionen')} onClick={() => setMenu(true)}>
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
              <p className="chat-empty">{t('Stell dem Coach eine Frage zu Training, Technik oder Aufbau.')}</p>
            )}
            <button type="button" className="text-btn chat-data-btn" onClick={showData}>
              {t('Welche Daten sieht der Coach?')}
            </button>
            {lines.map((l) =>
              l.kind === 'weekly' ? (
                <div key={l.id} className="chat-marker" data-weekly>
                  {l.text}
                </div>
              ) : (
              <div key={l.id} className={`bubble ${l.role}`}>
                {l.role === 'assistant' ? l.text && <Markdown text={l.text} /> : <p>{l.text}</p>}
                {l.note && <small className="bubble-note">{l.note}</small>}
              </div>
              ),
            )}
            {(busy || weekly) && (
              <div className="bubble assistant">
                {live ? (
                  <Markdown text={live} />
                ) : (
                  !status && <span className="typing">{weekly ? t('Der Coach erstellt den Wochenrückblick …') : t('Der Coach schreibt …')}</span>
                )}
                {status && <span className="tool-status">{status}</span>}
              </div>
            )}
            {weeklyError && !weekly && (
              <div className="weekly-note">
                <p>{t('Wochenrückblick konnte nicht erstellt werden: {msg}', { msg: weeklyError })}</p>
                {weeklyFail.wait != null && <p>{t('Die App versucht es von selbst noch einmal.')}</p>}
                <button type="button" className="text-btn" disabled={busy} onClick={() => void checkWeeklyReview({ manual: true })}>
                  {t('Jetzt erneut versuchen')}
                </button>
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
              rows={1}
              placeholder={t('Frage an den Coach')}
              aria-label={t('Nachricht')}
              value={input}
              disabled={busy || weekly}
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
                {t('Abbrechen')}
              </button>
            ) : (
              <button type="submit" className="composer-btn" disabled={!input.trim()}>
                {t('Senden')}
              </button>
            )}
          </form>
        </>
      )}

      {dataText !== null && (
        <div className="overlay" onClick={() => setDataText(null)}>
          <div className="sheet data-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-group">
              <div className="sheet-title">{t('Das sieht der Coach')}</div>
              <p className="data-hint">
                {t('Diese Übersicht wird mit jedem Gespräch an Anthropic gesendet (ca. {n}k Tokens). Sie bleibt während eines Gesprächs gleich.', {
                  n: Math.round(dataText.length / 3.5 / 100) / 10,
                })}
              </p>
              <pre className="data-text">{dataText}</pre>
            </div>
            <button className="sheet-btn cancel" onClick={() => setDataText(null)}>
              {t('Schliessen')}
            </button>
          </div>
        </div>
      )}

      {menu && (
        <Sheet
          onClose={() => setMenu(false)}
          actions={[
            { label: t('Neues Gespräch'), onClick: () => void newChat() },
            { label: t('Wochenrückblick jetzt erstellen'), onClick: () => void checkWeeklyReview({ manual: true }) },
            { label: t('Welche Daten sieht der Coach?'), onClick: showData },
            { label: t('API-Schlüssel ändern'), onClick: () => setChangingKey(true) },
            { label: t('API-Schlüssel löschen'), danger: true, onClick: () => void removeKey() },
          ]}
        />
      )}
    </div>
  )
}
