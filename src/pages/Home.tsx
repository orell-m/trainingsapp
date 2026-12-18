import { LOCALE, t, plural } from '../i18n'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { backupDue, exportAll } from '../backup'
import { Icon } from '../components/Icon'
import { NameDialog } from '../components/NameDialog'
import { RoutineList } from '../components/RoutineList'
import { Sheet } from '../components/Sheet'
import { dayStart, weekStart } from '../profileStats'
import { todayPlan, weekdayIndex } from '../splitStats'
import { useStore } from '../store'
import { useStartWorkout } from '../useStartWorkout'
import { DAY_MS, uid } from '../utils'

const weekdayFmt = new Intl.DateTimeFormat(LOCALE, { weekday: 'long' })

const DAY_LETTERS = [t('Mo'), t('Di'), t('Mi'), t('Do'), t('Fr'), t('Sa'), t('So')]

export function Home() {
  const templates = useStore((s) => s.templates)
  const folders = useStore((s) => s.folders)
  const workouts = useStore((s) => s.workouts)
  const saveFolder = useStore((s) => s.saveFolder)
  const lastBackupAt = useStore((s) => s.lastBackupAt)
  const snooze = useStore((s) => s.snoozeBackupReminder)
  const [now] = useState(() => Date.now())
  const remindBackup = useStore((s) => backupDue(s, now))
  const start = useStartWorkout()
  const nav = useNavigate()
  const [newMenu, setNewMenu] = useState(false)
  const [naming, setNaming] = useState(false)

  const activeFolder = folders.find((f) => f.active)
  const otherFolders = folders.filter((f) => f !== activeFolder)
  const inFolder = (id: string) => templates.filter((t) => t.folderId === id)
  const unfiled = templates.filter((t) => !t.folderId || !folders.some((f) => f.id === t.folderId))
  const newRoutinePath = activeFolder ? `/routine/neu?ordner=${activeFolder.id}` : '/routine/neu'

  // Wochenübersicht (Montag bis Sonntag).
  const week = useMemo(() => {
    const monday = weekStart(now)
    const trained = new Set(workouts.filter((w) => w.startedAt >= monday).map((w) => dayStart(w.startedAt)))
    const days = DAY_LETTERS.map((letter, i) => {
      const d = new Date(monday)
      d.setDate(d.getDate() + i)
      return { letter, done: trained.has(d.getTime()), today: d.getTime() === dayStart(now), future: d.getTime() > now }
    })
    return { days, count: workouts.filter((w) => w.startedAt >= monday).length }
  }, [workouts, now])

  // «Heute dran» laut Wochenplan des aktiven Ordners.
  const plan = useMemo(
    () =>
      activeFolder
        ? todayPlan(activeFolder.schedule, templates.filter((tpl) => tpl.folderId === activeFolder.id), workouts, now)
        : ({ kind: 'none' } as const),
    [activeFolder, templates, workouts, now],
  )
  const whenLabel = (daysAhead: number) =>
    daysAhead === 1
      ? t('morgen')
      : weekdayFmt.format(new Date(2024, 0, 1 + ((weekdayIndex(now) + daysAhead) % 7)))

  return (
    <div className="page">
      <h1>{t('Training')}</h1>

      {plan.kind === 'routine' && (
        <section className={`plan-today${plan.done ? ' done' : ''}`} aria-label={t('Heute dran')}>
          <div className="plan-today-text">
            <p className="plan-today-title">{t('Heute: {name}', { name: plan.template.name })}</p>
            <p className="plan-today-sub">
              {plural(plan.template.exercises.length, t('{n} Übung'), t('{n} Übungen'))}
            </p>
          </div>
          {plan.done ? (
            <span className="plan-today-done">
              <Icon name="check" size={20} />
              {t('erledigt')}
            </span>
          ) : (
            <button className="play-btn" aria-label={t('{name} starten', { name: plan.template.name })} onClick={() => start(plan.template.id)}>
              <Icon name="play" size={20} filled />
            </button>
          )}
        </section>
      )}

      {plan.kind === 'rest' && (
        <section className="plan-today rest" aria-label={t('Heute dran')}>
          <div className="plan-today-text">
            <p className="plan-today-title">{t('Heute: Ruhetag')}</p>
            {plan.next && (
              <p className="plan-today-sub">
                {t('Als Nächstes: {name} ({when})', { name: plan.next.template.name, when: whenLabel(plan.next.daysAhead) })}
              </p>
            )}
          </div>
        </section>
      )}

      <section className="week-card" aria-label={t('Wochenübersicht')}>
        <div className="week-dots">
          {week.days.map((d) => (
            <div key={d.letter} className={`week-day${d.today ? ' today' : ''}${d.future ? ' future' : ''}`}>
              <span className={`dot${d.done ? ' on' : ''}`} aria-label={d.done ? t('trainiert') : t('kein Training')} />
              <small>{d.letter}</small>
            </div>
          ))}
        </div>
        <p className="week-text">
          {week.count === 0
            ? t('Noch kein Training diese Woche')
            : plural(week.count, t('{n} Training diese Woche'), t('{n} Trainings diese Woche'))}
        </p>
      </section>

      {remindBackup && (
        <div className="backup-reminder">
          <Icon name="save" size={18} />
          <span className="backup-text">
            {lastBackupAt
              ? t('Export vor {n} Tagen', { n: Math.floor((now - lastBackupAt) / DAY_MS) })
              : t('Noch nie gesichert')}
          </span>
          <button className="text-btn" onClick={exportAll}>
            {t('Exportieren')}
          </button>
          <button className="text-btn muted" onClick={snooze}>
            {t('Später')}
          </button>
        </div>
      )}

      <div className="section-head top">
        <h2>{t('Routinen')}</h2>
        <button className="text-btn" onClick={() => setNewMenu(true)}>
          {t('+ Neu')}
        </button>
      </div>

      {templates.length === 0 && folders.length === 0 && (
        <div className="empty-card">
          <p>{t('Noch keine Routinen.')}</p>
          <p className="muted">{t('Erstelle einen Ordner wie „Push Pull Leg“ und darin Routinen wie „Push“ mit deinen Übungen und Sets.')}</p>
          <button className="btn-primary" onClick={() => setNaming(true)}>
            {t('Ersten Ordner erstellen')}
          </button>
        </div>
      )}

      {activeFolder && (
        <section className="folder-card">
          <button className="folder-head" onClick={() => nav(`/ordner/${activeFolder.id}`)}>
            <Icon name="book" size={20} />
            <span className="folder-name">{activeFolder.name}</span>
            <span className="badge-active">{t('Aktiv')}</span>
            <span className="chev" aria-hidden="true">
              ›
            </span>
          </button>
          <div className="folder-body">
            {inFolder(activeFolder.id).length === 0 ? (
              <p className="muted">{t('Noch keine Routinen in diesem Ordner.')}</p>
            ) : (
              <RoutineList templates={inFolder(activeFolder.id)} />
            )}
          </div>
        </section>
      )}

      {otherFolders.length > 0 && (
        <div className="folder-list">
          {otherFolders.map((f) => (
            <button key={f.id} className="folder-row" onClick={() => nav(`/ordner/${f.id}`)}>
              <Icon name="book" size={20} />
              <span className="folder-name">{f.name}</span>
              <span className="muted">
                {plural(inFolder(f.id).length, t('{n} Routine'), t('{n} Routinen'))}
              </span>
              <span className="chev" aria-hidden="true">
                ›
              </span>
            </button>
          ))}
        </div>
      )}

      {unfiled.length > 0 && (
        <>
          {folders.length > 0 && <h3 className="unfiled-title">{t('Ohne Ordner')}</h3>}
          <RoutineList templates={unfiled} />
        </>
      )}

      <button className="text-btn wide start-empty" onClick={() => start(null)}>
        {t('+ Leeres Training starten')}
      </button>

      {newMenu && (
        <Sheet
          title={t('Neu')}
          onClose={() => setNewMenu(false)}
          actions={[
            { label: activeFolder ? t('Neue Routine in „{name}“', { name: activeFolder.name }) : t('Neue Routine'), onClick: () => nav(newRoutinePath) },
            { label: t('Neuer Ordner'), onClick: () => setNaming(true) },
          ]}
        />
      )}

      {naming && (
        <NameDialog
          title={t('Neuer Ordner')}
          confirmLabel={t('Erstellen')}
          onCancel={() => setNaming(false)}
          onDone={(name) => {
            const id = uid()
            saveFolder({ id, name, active: folders.length === 0, createdAt: Date.now() })
            setNaming(false)
            nav(`/ordner/${id}`)
          }}
        />
      )}
    </div>
  )
}
