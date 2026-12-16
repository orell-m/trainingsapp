import { LOCALE, t } from '../i18n'
import { useState } from 'react'
import { currentGoal, fmtSpan, GOAL_FOCI, goalDetail, goalTitle, pastGoals } from '../goals'
import { ask } from '../dialogs'
import { useStore } from '../store'
import { useNow } from '../utils'
import type { Goal, GoalFocus } from '../types'
import { Segmented } from './Segmented'

const dayFmt = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' })
const monthFmt = new Intl.DateTimeFormat(LOCALE, { month: 'short', year: 'numeric' })

/** «2026-12-07» für ein Datumsfeld (Ortszeit). */
const toInput = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** Datumsfeld → Beginn des Tages (Ortszeit); `endOfDay`: letzte Millisekunde des Tages. */
const fromInput = (v: string, endOfDay: boolean) => {
  const [y, m, d] = v.split('-').map(Number)
  return new Date(y, m - 1, d + (endOfDay ? 1 : 0)).getTime() - (endOfDay ? 1 : 0)
}

type Editor = { kind: 'new' } | { kind: 'fix'; id: string } | { kind: 'edit'; id: string }

/** Formular zum Setzen, Korrigieren und Bearbeiten eines Ziels. */
function GoalDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const goals = useStore((s) => s.goals)
  const setGoal = useStore((s) => s.setGoal)
  const updateGoal = useStore((s) => s.updateGoal)
  const deleteGoal = useStore((s) => s.deleteGoal)
  const current = currentGoal(goals)

  // «Ändern» beim aktuellen Ziel: neues Ziel setzen oder das bestehende korrigieren.
  const [mode, setMode] = useState<'new' | 'fix'>(editor.kind === 'fix' ? 'fix' : 'new')
  const target = editor.kind === 'new' ? current : goals.find((g) => g.id === editor.id)
  const editing = mode === 'fix' || editor.kind === 'edit'
  const base = editing ? target : current

  const [focus, setFocus] = useState<GoalFocus>(base?.focus ?? 'muscle')
  const [text, setText] = useState(base?.text ?? '')
  const [note, setNote] = useState(editing ? (base?.note ?? '') : '')
  const [start, setStart] = useState(target ? toInput(target.startedAt) : '')
  const [end, setEnd] = useState(target?.endedAt != null ? toInput(target.endedAt) : '')

  const onMode = (m: 'new' | 'fix') => {
    setMode(m)
    // Beide Wege starten mit den Werten des aktuellen Ziels; die Notiz gehört nur zur Korrektur.
    setFocus(current?.focus ?? 'muscle')
    setText(current?.text ?? '')
    setNote(m === 'fix' ? (current?.note ?? '') : '')
  }

  const custom = focus === 'custom'
  const valid = !custom || text.trim().length > 0
  const dateOk = !editing || !target || (!!start && (target.endedAt == null || (!!end && fromInput(end, true) >= fromInput(start, false))))

  const save = () => {
    if (!valid || !dateOk) return
    if (editing && target) {
      updateGoal(target.id, {
        focus,
        text,
        note,
        startedAt: fromInput(start, false),
        ...(target.endedAt != null ? { endedAt: fromInput(end, true) } : {}),
      })
    } else {
      setGoal({ focus, text, note })
    }
    onClose()
  }

  const remove = async () => {
    if (!target) return
    if (!(await ask(t('Ziel «{name}» löschen?', { name: goalTitle(target) }), { confirmLabel: t('Löschen'), danger: true }))) return
    deleteGoal(target.id)
    onClose()
  }

  const title = editor.kind === 'edit' ? t('Ziel bearbeiten') : current ? t('Ziel ändern') : t('Ziel festlegen')

  return (
    <div className="overlay center" onClick={onClose}>
      <form
        className="name-dialog goal-dialog"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <h3>{title}</h3>

        {editor.kind === 'new' && current && (
          <>
            <Segmented
              label={t('Art der Änderung')}
              options={[
                { value: 'new', label: t('Neues Ziel') },
                { value: 'fix', label: t('Korrigieren') },
              ]}
              value={mode}
              onChange={onMode}
            />
            <p className="goal-hint">
              {mode === 'new'
                ? t('«{name}» endet heute und bleibt unter «Frühere Ziele» erhalten.', { name: goalTitle(current) })
                : t('Das aktuelle Ziel wird nur umformuliert, es beginnt nicht neu.')}
            </p>
          </>
        )}

        <div className="chips wrap" role="group" aria-label={t('Fokus')}>
          {GOAL_FOCI.map((f) => (
            <button
              key={f.value}
              type="button"
              className={`chip${focus === f.value ? ' on' : ''}`}
              aria-pressed={focus === f.value}
              onClick={() => setFocus(f.value)}
            >
              {f.label}
            </button>
          ))}
        </div>

        <input
          value={text}
          placeholder={custom ? t('Dein Ziel') : t('Genauer (optional), z. B. Brust und Schultern')}
          aria-label={custom ? t('Dein Ziel') : t('Beschreibung')}
          onChange={(e) => setText(e.target.value)}
        />
        <input value={note} placeholder={t('Notiz (optional)')} aria-label={t('Notiz')} onChange={(e) => setNote(e.target.value)} />

        {editing && target && (
          <div className="goal-dates">
            <label>
              {t('Beginn')}
              <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            {target.endedAt != null && (
              <label>
                {t('Ende')}
                <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
              </label>
            )}
          </div>
        )}

        <div className="row-gap">
          {editing && target && (
            <button type="button" className="btn-danger-soft" onClick={() => void remove()}>
              {t('Löschen')}
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={onClose}>
            {t('Abbrechen')}
          </button>
          <button type="submit" className="btn-primary" disabled={!valid || !dateOk}>
            {t('Speichern')}
          </button>
        </div>
      </form>
    </div>
  )
}

/** Profil: aktuelles Ziel und frühere Ziele mit Zeitraum. */
export function GoalSection() {
  const goals = useStore((s) => s.goals)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [showPast, setShowPast] = useState(false)
  const now = useNow(60_000)
  const current = currentGoal(goals)
  const past = pastGoals(goals)

  return (
    <section className="goal-card card" aria-label={t('Trainingsziel')}>
      <div className="goal-head">
        <small>{t('Aktuelles Ziel')}</small>
        {current && (
          <button className="text-btn small" onClick={() => setEditor({ kind: 'new' })}>
            {t('Ändern')}
          </button>
        )}
      </div>

      {current ? (
        <>
          <h3 className="goal-title">{goalTitle(current)}</h3>
          {goalDetail(current) && <p className="goal-detail">{goalDetail(current)}</p>}
          <p className="muted small">
            {t('seit {date}', { date: dayFmt.format(current.startedAt) })} · {fmtSpan(current.startedAt, now)}
          </p>
          {current.note && <p className="goal-note">{current.note}</p>}
        </>
      ) : (
        <>
          <p className="goal-detail">{t('Noch kein Ziel festgelegt, zum Beispiel Muskelaufbau oder Kraft.')}</p>
          <button className="btn-primary wide" onClick={() => setEditor({ kind: 'new' })}>
            {t('Ziel festlegen')}
          </button>
        </>
      )}

      {past.length > 0 && (
        <>
          <button className="goal-toggle" aria-expanded={showPast} onClick={() => setShowPast((v) => !v)}>
            {t('Frühere Ziele ({n})', { n: past.length })}<span aria-hidden="true">{showPast ? '⌃' : '⌄'}</span>
          </button>
          {showPast && (
            <ul className="goal-list">
              {past.map((g: Goal) => (
                <li key={g.id}>
                  <button onClick={() => setEditor({ kind: 'edit', id: g.id })} aria-label={t('{name} bearbeiten', { name: goalTitle(g) })}>
                    <strong>{goalTitle(g)}</strong>
                    {goalDetail(g) && <span>{goalDetail(g)}</span>}
                    <small>
                      {monthFmt.format(g.startedAt)} – {monthFmt.format(g.endedAt!)} ({fmtSpan(g.startedAt, g.endedAt!)})
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {editor && <GoalDialog editor={editor} onClose={() => setEditor(null)} />}
    </section>
  )
}
