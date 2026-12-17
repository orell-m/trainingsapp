import { useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { ProfileMuscles } from '../components/ProfileMuscles'
import { ProfileOverview, type ProfileArea } from '../components/ProfileOverview'
import { ProfileProgress } from '../components/ProfileProgress'
import { ProfileWellbeing } from '../components/ProfileWellbeing'
import { RangePicker } from '../components/RangePicker'
import { Tabs } from '../components/Tabs'
import { LOCALE, t } from '../i18n'
import { dayStart, lastWeeks, workoutStreak, weekStart, workoutsPerWeek } from '../profileStats'
import { useStore } from '../store'
import { fmtNum, round1, useNow } from '../utils'
import { MAX_WEEKS, RANGE_WEEKS } from '../weekLabels'

const longDate = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' })

const DEFAULT_WEEKS = 8

const AREAS: { value: ProfileArea; label: string }[] = [
  { value: 'uebersicht', label: t('Übersicht') },
  { value: 'fortschritt', label: t('Fortschritt') },
  { value: 'muskeln', label: t('Muskeln') },
  { value: 'befinden', label: t('Befinden') },
]

export function Profile() {
  const name = useStore((s) => s.profileName)
  const setName = useStore((s) => s.setProfileName)
  const workouts = useStore((s) => s.workouts)

  // Ändert sich nur beim Wechsel von Tag bzw. Woche, auch wenn die App offen bleibt.
  const now = useNow(60_000)
  const today = dayStart(now)
  const monday = weekStart(now)
  const allWeeks = useMemo(() => lastWeeks(monday, MAX_WEEKS), [monday])
  const thisWeek = allWeeks[allWeeks.length - 1]

  const [editing, setEditing] = useState(false)
  const [params, setParams] = useSearchParams()
  const area = AREAS.find((a) => a.value === params.get('bereich'))?.value ?? 'uebersicht'
  // Ein Zeitraum für alle Bereiche; steht in der URL, damit er beim Zurückkehren erhalten bleibt.
  const weeksBack = RANGE_WEEKS.find((w) => String(w) === params.get('zeitraum')) ?? DEFAULT_WEEKS
  // Ohne preventScrollReset springt die Seite beim Wechsel nach oben. Die übrigen Parameter bleiben erhalten.
  const setParam = (key: string, value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set(key, value)
        return next
      },
      { replace: true, preventScrollReset: true },
    )
  // Klebt die Leiste schon oben, rückt der neue Bereich an ihren Anfang, damit sie ihn nicht überdeckt.
  const barRef = useRef<HTMLDivElement>(null)
  const openArea = (a: ProfileArea) => {
    const top = barRef.current?.getBoundingClientRect().top ?? 0
    if (top < 0) window.scrollTo({ top: window.scrollY + top })
    setParam('bereich', a)
  }
  const setWeeksBack = (w: number) => setParam('zeitraum', String(w))

  const weeks = useMemo(() => allWeeks.slice(-weeksBack), [allWeeks, weeksBack])
  const perWeekAll = useMemo(() => workoutsPerWeek(workouts, allWeeks), [workouts, allWeeks])
  const perWeek = perWeekAll.slice(-weeksBack)

  // Ø über abgeschlossene Wochen des Zeitraums (die laufende Woche ist noch nicht fertig).
  const done = perWeek.slice(0, -1)
  const avg = done.length ? done.reduce((a, b) => a + b, 0) / done.length : 0
  const streak = workoutStreak(workouts, thisWeek)
  const total = workouts.length
  const first = total ? Math.min(...workouts.map((w) => w.startedAt)) : null

  const finishEdit = () => setEditing(false)

  return (
    <div className="page">
      <div className="profile-head">
        <Link className="icon-btn settings-link" to="/einstellungen" aria-label={t('Einstellungen')}>
          <Icon name="gear" size={22} />
        </Link>
        {editing ? (
          <input
            className="profile-name-input"
            autoFocus
            aria-label={t('Dein Name')}
            placeholder={t('Dein Name')}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={finishEdit}
            onKeyDown={(e) => e.key === 'Enter' && finishEdit()}
          />
        ) : (
          <button className="profile-title" onClick={() => setEditing(true)} aria-label={t('Namen bearbeiten')}>
            <h1>{name.trim() || t('Profil')}</h1>
            <span className="profile-edit">
              <Icon name="edit" size={18} />
              {!name.trim() && t('Name hinzufügen')}
            </span>
          </button>
        )}
        <p className="muted small">{first ? t('{n} Trainings seit {date}', { n: total, date: longDate.format(first) }) : t('Noch keine Trainings')}</p>
      </div>

      <div className="record-grid profile-tiles">
        <div className="record">
          <small>{t('Diese Woche')}</small>
          <strong>{perWeekAll[perWeekAll.length - 1]}</strong>
        </div>
        <div className="record">
          <small>{t('Ø pro Woche')}</small>
          <strong>{fmtNum(round1(avg))}</strong>
          <span>{t('{n} Wochen', { n: weeksBack })}</span>
        </div>
        <div className="record">
          <small>{t('Serie')}</small>
          <strong>{streak}</strong>
          <span>{streak === 1 ? t('Woche') : t('Wochen')}</span>
        </div>
      </div>

      {/* Leerer Anker an der Stelle, an der die Leiste ohne Kleben stünde. */}
      <div ref={barRef} />
      <div className="profile-bar">
        <Tabs label={t('Bereich')} options={AREAS} value={area} onChange={openArea} />
        <RangePicker value={weeksBack} onChange={setWeeksBack} />
      </div>

      {area === 'uebersicht' && (
        <ProfileOverview
          weeks={weeks}
          perWeek={perWeek}
          average={avg}
          weeksBack={weeksBack}
          now={now}
          onOpen={openArea}
        />
      )}
      {area === 'fortschritt' && <ProfileProgress weeksBack={weeksBack} now={now} />}
      {area === 'muskeln' && (
        <ProfileMuscles weeks={weeks} allWeeks={allWeeks} today={today} />
      )}
      {area === 'befinden' && <ProfileWellbeing weeks={weeks} weeksBack={weeksBack} now={now} />}
    </div>
  )
}
