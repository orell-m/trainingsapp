import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { backupDue, exportAll } from '../backup'
import { Icon } from '../components/Icon'
import { NameDialog } from '../components/NameDialog'
import { RoutineList } from '../components/RoutineList'
import { Sheet } from '../components/Sheet'
import { dayStart, weekStart } from '../profileStats'
import { useStore } from '../store'
import { useStartWorkout } from '../useStartWorkout'
import { DAY_MS, uid } from '../utils'

const DAY_LETTERS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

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

  return (
    <div className="page">
      <h1>Training</h1>

      <section className="week-card" aria-label="Wochenübersicht">
        <div className="week-dots">
          {week.days.map((d) => (
            <div key={d.letter} className={`week-day${d.today ? ' today' : ''}${d.future ? ' future' : ''}`}>
              <span className={`dot${d.done ? ' on' : ''}`} aria-label={d.done ? 'trainiert' : 'kein Training'} />
              <small>{d.letter}</small>
            </div>
          ))}
        </div>
        <p className="week-text">
          {week.count === 0
            ? 'Noch kein Training diese Woche'
            : `${week.count} ${week.count === 1 ? 'Training' : 'Trainings'} diese Woche`}
        </p>
      </section>

      {remindBackup && (
        <div className="backup-reminder">
          <Icon name="save" size={18} />
          <span className="backup-text">
            {lastBackupAt
              ? `Export vor ${Math.floor((now - lastBackupAt) / DAY_MS)} Tagen`
              : 'Noch nie gesichert'}
          </span>
          <button className="text-btn" onClick={exportAll}>
            Exportieren
          </button>
          <button className="text-btn muted" onClick={snooze}>
            Später
          </button>
        </div>
      )}

      <div className="section-head top">
        <h2>Routinen</h2>
        <button className="text-btn" onClick={() => setNewMenu(true)}>
          + Neu
        </button>
      </div>

      {templates.length === 0 && folders.length === 0 && (
        <div className="empty-card">
          <p>Noch keine Routinen.</p>
          <p className="muted">Erstelle einen Ordner wie „Push Pull Leg“ und darin Routinen wie „Push“ mit deinen Übungen und Sets.</p>
          <button className="btn-primary" onClick={() => setNaming(true)}>
            Ersten Ordner erstellen
          </button>
        </div>
      )}

      {activeFolder && (
        <section className="folder-card">
          <button className="folder-head" onClick={() => nav(`/ordner/${activeFolder.id}`)}>
            <Icon name="book" size={20} />
            <span className="folder-name">{activeFolder.name}</span>
            <span className="badge-active">Aktiv</span>
            <span className="chev" aria-hidden="true">
              ›
            </span>
          </button>
          <div className="folder-body">
            {inFolder(activeFolder.id).length === 0 ? (
              <p className="muted">Noch keine Routinen in diesem Ordner.</p>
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
                {inFolder(f.id).length} {inFolder(f.id).length === 1 ? 'Routine' : 'Routinen'}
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
          {folders.length > 0 && <h3 className="unfiled-title">Ohne Ordner</h3>}
          <RoutineList templates={unfiled} />
        </>
      )}

      <button className="text-btn wide start-empty" onClick={() => start(null)}>
        + Leeres Training starten
      </button>

      {newMenu && (
        <Sheet
          title="Neu"
          onClose={() => setNewMenu(false)}
          actions={[
            { label: activeFolder ? `Neue Routine in „${activeFolder.name}“` : 'Neue Routine', onClick: () => nav(newRoutinePath) },
            { label: 'Neuer Ordner', onClick: () => setNaming(true) },
          ]}
        />
      )}

      {naming && (
        <NameDialog
          title="Neuer Ordner"
          confirmLabel="Erstellen"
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
