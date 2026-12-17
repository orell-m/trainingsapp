import { LOCALE, plural, t } from '../i18n'
import { entryName } from '../data/exercises'
import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { exportAll, importFile } from '../backup'
import { Sheet, type SheetAction } from '../components/Sheet'
import { computePrs } from '../prs'
import { useExerciseMap, useStore } from '../store'
import type { Workout } from '../types'
import { fmtDuration, setsLabel, stars, volume } from '../utils'
import { fmtWeight } from '../weights'

const dateFmt = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' })
const monthFmt = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' })
const MAX_EXERCISES = 3

export function History() {
  const workouts = useStore((s) => s.workouts)
  const defaultUnit = useStore((s) => s.settings.unit)
  const exMap = useExerciseMap()
  const nav = useNavigate()
  const prs = useMemo(() => computePrs(workouts), [workouts])
  const fileInput = useRef<HTMLInputElement>(null)
  const [menu, setMenu] = useState(false)

  // Neueste zuerst, gruppiert nach Kalendermonat.
  const months = useMemo(() => {
    const groups: { key: string; title: string; items: Workout[] }[] = []
    for (const w of [...workouts].sort((a, b) => b.startedAt - a.startedAt)) {
      const d = new Date(w.startedAt)
      const key = `${d.getFullYear()}-${d.getMonth()}`
      const last = groups.at(-1)
      if (last?.key === key) last.items.push(w)
      else groups.push({ key, title: monthFmt.format(d), items: [w] })
    }
    return groups
  }, [workouts])


  const menuActions: SheetAction[] = [
    { label: t('Exportieren'), onClick: exportAll },
    { label: t('Importieren'), onClick: () => fileInput.current?.click() },
  ]

  return (
    <div className="page">
      <div className="page-head">
        <h1>{t('Verlauf')}</h1>
        <button className="icon-btn" aria-label={t('Mehr')} onClick={() => setMenu(true)}>
          •••
        </button>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          void importFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {menu && <Sheet actions={menuActions} onClose={() => setMenu(false)} />}
      {workouts.length === 0 && <p className="empty">{t('Noch keine abgeschlossenen Trainings.')}</p>}

      {months.map((m) => (
        <section key={m.key}>
          <h2 className="month-title">
            {m.title} · {plural(m.items.length, t('{n} Training'), t('{n} Trainings'))}
          </h2>
          {m.items.map((w) => {
            const sets = w.exercises.reduce((n, e) => n + e.sets.filter((s) => s.type !== 'warmup').length, 0)
            const unit = w.unit ?? defaultUnit
            const wPrs = prs.get(w.id)
            const rmN = wPrs?.filter((p) => p.kind === 'e1rm').length ?? 0
            const otherN = (wPrs?.length ?? 0) - rmN
            const r = w.review
            const shown = w.exercises.slice(0, MAX_EXERCISES)
            const more = w.exercises.length - shown.length
            return (
              <article key={w.id} className="card clickable history-card" onClick={() => nav(`/verlauf/${w.id}`)}>
                <div className="history-top">
                  <h3>{w.name}</h3>
                  {r && (r.rating != null || r.rpe != null) && (
                    <span className="review-line">
                      {r.rating != null && <span className="review-stars">{stars(r.rating)}</span>}
                      {r.rpe != null && <span>RPE {r.rpe}</span>}
                    </span>
                  )}
                  <span className="chev" aria-hidden="true">
                    ›
                  </span>
                </div>
                <p className="muted history-meta">
                  {dateFmt.format(w.startedAt).replace('.,', ',')}
                  {w.location ? ` · ${w.location}` : ''}
                </p>
                <p className="history-figures">
                  {fmtDuration(((w.finishedAt ?? w.startedAt) - w.startedAt) / 1000)} ·{' '}
                  {fmtWeight(volume(w.exercises), unit)} · {sets} Sets
                  {rmN > 0 && (
                    <span className="pr-badge-small gold" title={t('Neues 1RM')}>
                      🥇 {rmN > 1 ? t('{n}× 1RM', { n: rmN }) : t('1RM')}
                    </span>
                  )}
                  {otherN > 0 && (
                    <span className="pr-badge-small" title={t('Bestleistungen')}>
                      🏆 {otherN}
                    </span>
                  )}
                </p>
                {w.note && <p className="history-note">{w.note}</p>}
                <ul className="history-summary">
                  {shown.map((e) => (
                    <li key={e.id}>
                      {setsLabel(e.sets)} × {entryName(exMap, e)}
                    </li>
                  ))}
                  {more > 0 && <li className="muted">{t('+{n} weitere', { n: more })}</li>}
                </ul>
              </article>
            )
          })}
        </section>
      ))}
    </div>
  )
}
