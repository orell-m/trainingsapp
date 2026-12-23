import { create } from 'zustand'
import { t, LANG } from '../i18n'
import { entryName } from '../data/exercises'
import { currentGoal, goalDetail, goalTitle } from '../goals'
import { groupsIn, lastWeeks, setsOf, setsPerGroupByWeek, weekStart } from '../profileStats'
import { progression, stagnation, wellbeing, WELLBEING_FIELDS } from '../progress'
import { useStore } from '../store'
import { fmtFixed1, fmtPercent, fmtSets, uid } from '../utils'
import { getApiKey } from './apiKey'
import { CoachReplyError, coachErrorMessage, transientError } from './client'
import { buildCoachContext, dateFull, dateShort, exerciseMapOf, type CoachData } from './context'
import { askCoach } from './send'
import { useCoach, type CoachMessage } from './store'

/** Höchstens so viele Versuche pro Termin starten von selbst (jeder kann etwas kosten). */
const MAX_ATTEMPTS = 4
/** Wartezeit vor dem nächsten Versuch: nach einem Verbindungsabbruch kurz, bei einer Störung länger. */
const RETRY_MS = { connection: 10_000, server: 5 * 60_000 }
/** So oft (bei offener App) wird geprüft, ob ein Bericht fällig ist. */
export const CHECK_MS = 60_000

/** Flüchtiger Zustand (nicht gespeichert): läuft gerade ein Bericht oder eine Frage. */
export const useCoachActivity = create<{ weekly: boolean; sending: boolean }>(() => ({
  weekly: false,
  sending: false,
}))

/** Letzter Sonntag 09:00 (Ortszeit), der erreicht oder vorbei ist: der Termin des Wochenrückblicks. */
export function lastDue(now: number): number {
  const d = new Date(now)
  d.setHours(9, 0, 0, 0)
  d.setDate(d.getDate() - d.getDay())
  if (d.getTime() > now) d.setDate(d.getDate() - 7)
  return d.getTime()
}

/** Montag 00:00 der Woche, die zum Termin gehört (Montag–Sonntag vor dem Sonntag-Termin). */
export function reviewWeekStart(due: number): number {
  return weekStart(due)
}

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const dayDate = (ms: number) => dateFull.format(ms)

/** Frische Fakten zur Woche aus dem aktuellen Stand des Stores (der Kontext eines Gesprächs kann veraltet sein). */
function weekFacts(data: CoachData, from: number, to: number, now: number): string {
  const exMap = exerciseMapOf(data)
  const done = data.workouts.filter((w) => w.finishedAt != null)
  const week = done.filter((w) => w.startedAt >= from && w.startedAt < to).sort((a, b) => a.startedAt - b.startedAt)
  const out: string[] = []

  const goal = currentGoal(data.goals)
  out.push(
    goal
      ? `Aktuelles Ziel: ${goalTitle(goal)}${goalDetail(goal) ? ` – ${goalDetail(goal)}` : ''}.`
      : 'Aktuelles Ziel: keins festgelegt.',
  )
  out.push(`Trainings in der Woche: ${week.length}${week.length ? ` (${week.map((w) => `${dateShort.format(w.startedAt)} ${w.name}`).join('; ')})` : ''}.`)

  // Wochenplan des aktiven Ordners gegen die tatsächlichen Trainings.
  const folder = data.folders.find((f) => f.active)
  if (folder?.schedule?.some((id) => id)) {
    out.push(`Wochenplan des aktiven Ordners «${folder.name}» (geplant → gemacht):`)
    folder.schedule.forEach((id, i) => {
      const day = new Date(from)
      day.setDate(day.getDate() + i)
      const start = day.getTime()
      const next = new Date(start)
      next.setDate(next.getDate() + 1)
      const doneThatDay = week.filter((w) => w.startedAt >= start && w.startedAt < next.getTime())
      const planned = id ? (data.templates.find((tpl) => tpl.id === id)?.name ?? 'Routine') : null
      const result = doneThatDay.length ? `gemacht: ${doneThatDay.map((w) => w.name).join(', ')}` : planned ? 'verpasst' : '–'
      out.push(`- ${WEEKDAYS[i]}: ${planned ?? 'Ruhetag'} → ${result}`)
    })
  } else {
    out.push('Kein Wochenplan im aktiven Ordner hinterlegt.')
  }

  // Sätze je Muskelgruppe: Woche gegenüber dem Durchschnitt der 4 Wochen davor.
  const weeks = lastWeeks(from, 5)
  const sets = setsPerGroupByWeek(done, exMap, weeks)
  const groups = groupsIn(sets.values()).filter((g) => weeks.some((w) => setsOf(sets.get(w), g) > 0))
  if (groups.length) {
    out.push('Gewichtete Sätze je Muskelgruppe (Woche | Ø der 4 Wochen davor):')
    for (const g of groups) {
      const prev = weeks.slice(0, 4).reduce((sum, w) => sum + setsOf(sets.get(w), g), 0) / 4
      out.push(`- ${g}: ${fmtSets(setsOf(sets.get(from), g))} | ${fmtSets(prev)}`)
    }
  }

  const stalls = stagnation(data.workouts, exMap, now)
  out.push(
    stalls.length
      ? `Stillstand (letzte 5 Einheiten ohne Verbesserung): ${stalls
          .slice(0, 10)
          .map((s) => entryName(exMap, s))
          .join('; ')}.`
      : 'Stillstand: keine Übung betroffen.',
  )

  const prog = progression(data.workouts, exMap, 28, now)
  if (prog.items.length) {
    const fmt = (i: (typeof prog.items)[number]) => `${entryName(exMap, i)} ${fmtPercent(i.change)}`
    out.push(
      `Fortschritt der letzten 4 Wochen (Ø ${prog.average != null ? fmtPercent(prog.average) : '–'}): am meisten ${prog.items
        .slice(0, 3)
        .map(fmt)
        .join('; ')}; am wenigsten ${prog.items.slice(-3).map(fmt).join('; ')}.`,
    )
  }

  const wb = wellbeing(data.workouts, [from], 28, now)
  const label = { rpe: 'RPE', rating: 'Bewertung', energy: 'Energie' } as const
  const means = (m: Record<(typeof WELLBEING_FIELDS)[number], number | null>) =>
    WELLBEING_FIELDS.filter((f) => m[f] != null)
      .map((f) => `${label[f]} ${fmtFixed1(m[f]!)}`)
      .join(', ')
  const thisWeek = wb.weeks[0]
  out.push(
    `Befinden: Woche ${means(thisWeek) || 'keine Rückmeldungen'}; letzte 4 Wochen ${means(wb.recent) || '–'}; die 4 Wochen davor ${means(wb.before) || '–'}.`,
  )
  return out.join('\n')
}

/** Auftrag an den Coach, mit frischen Fakten (der Kontext im Systemprompt ist die vollständige Übersicht). */
export function weeklyPrompt(data: CoachData, due: number, now: number): string {
  const from = reviewWeekStart(due)
  const to = new Date(from)
  to.setDate(to.getDate() + 7)
  const lastDay = new Date(to)
  lastDay.setDate(lastDay.getDate() - 1)
  const range = `${dayDate(from)} bis ${dayDate(lastDay.getTime())}`
  return `[Automatischer Wochenrückblick, vom System ausgelöst. Der Nutzer hat nichts geschrieben.]

Mach den Wochenrückblick für die Woche ${range} (Montag bis Sonntag) und schlage vor, wie das Training der nächsten Woche angepasst werden soll. ${LANG === 'en' ? 'Antworte auf Englisch.' : ''}

Gliederung:
1. Was gut lief.
2. Was auffällt: Volumen je Muskelgruppe gegenüber Ziel und Wochenplan, Stillstand, Fortschritt, Befinden, verpasste Trainings laut Wochenplan.
3. Konkrete Anpassungen für nächste Woche (Übungen, Sätze, Gewichte und Wiederholungen, wenn nötig der Wochenplan), bezogen auf das aktuelle Ziel.

Knapp und gut gegliedert (Markdown, kurze Abschnitte, Aufzählungen). Nutze die Werkzeuge, wenn du Details brauchst (z. B. Verlauf einzelner Übungen); verlass dich für die Woche auf die folgenden aktuellen Fakten und die Datenübersicht.

Aktuelle Fakten (Stand ${dateFull.format(now)}):
${weekFacts(data, from, to.getTime(), now)}`
}

/**
 * Prüft, ob ein Wochenrückblick fällig ist, und erstellt ihn. Mehrfaches gleichzeitiges Aufrufen ist harmlos.
 * `manual`: vom Nutzer ausgelöst, dann unabhängig von Termin, Einstellung und bisherigen Fehlversuchen.
 */
export async function checkWeeklyReview({ manual = false, now = Date.now() } = {}): Promise<void> {
  const activity = useCoachActivity.getState()
  if (activity.weekly || activity.sending) return
  if (!getApiKey() || (!manual && !useStore.getState().settings.weeklyReview)) return
  const due = lastDue(now)
  const coach = useCoach.getState()
  const fail = coach.weeklyFail?.due === due ? coach.weeklyFail : null
  if (!manual) {
    if (coach.weeklyDue >= due) return
    if (fail && (fail.wait == null || fail.attempts >= MAX_ATTEMPTS || now - fail.at < fail.wait)) return
  }

  const data = useStore.getState()
  // Ohne ein einziges beendetes Training gibt es nichts zu besprechen.
  if (!data.workouts.some((w) => w.finishedAt != null)) {
    if (manual)
      coach.setWeeklyFail({ due, attempts: 0, at: now, wait: null, message: t('Noch kein beendetes Training') })
    else coach.setWeeklyDue(due)
    return
  }

  useCoachActivity.setState({ weekly: true })
  const startLength = coach.messages.length
  const attempts = (fail?.attempts ?? 0) + 1
  // Schon vor der Anfrage speichern: Beendet iOS die App mittendrin, zählt der Versuch trotzdem.
  coach.setWeeklyFail({ due, attempts, at: now, wait: RETRY_MS.connection, message: '' })
  try {
    // Die Übersicht eines laufenden Gesprächs bleibt unverändert (sonst lehnt die API den Verlauf ab);
    // der aktuelle Stand kommt dann mit dem Auftrag am Ende.
    const fresh = buildCoachContext(data, now)
    const context = coach.messages.length && coach.context ? coach.context : fresh
    const update =
      context === fresh ? '' : `\n\nAktuelle Datenübersicht (ersetzt die ältere aus dem Systemprompt):\n${fresh}`
    const order: CoachMessage = { role: 'user', content: weeklyPrompt(data, due, now) + update }
    const req = askCoach([...coach.messages, order], context, { onText: () => {}, onStatus: () => {} })
    const reply = await req.done
    const latest = useCoach.getState()
    // Gespräch wurde inzwischen geändert (z. B. neues Gespräch): Bericht verwerfen, später neu versuchen.
    if (latest.messages.length !== startLength) return latest.setWeeklyFail(fail)
    if (!reply.text.trim()) throw new CoachReplyError(reply.note ?? t('Die Antwort war leer'))
    const from = reviewWeekStart(due)
    const end = new Date(from)
    end.setDate(end.getDate() + 6)
    latest.addWeekly(
      [order, ...reply.messages],
      [
        {
          id: uid(),
          role: 'user',
          kind: 'weekly',
          text: t('Wochenrückblick · {from}–{to}', { from: dayDate(from), to: dayDate(end.getTime()) }),
        },
        { id: uid(), role: 'assistant', text: reply.text, note: reply.note },
      ],
      context,
      due,
    )
  } catch (e) {
    const kind = transientError(e)
    const wait = kind && attempts < MAX_ATTEMPTS ? RETRY_MS[kind] : null
    useCoach.getState().setWeeklyFail({ due, attempts, at: Date.now(), wait, message: coachErrorMessage(e) })
    // Ist die App noch sichtbar, nicht erst auf die nächste Rückkehr warten.
    if (wait != null)
      setTimeout(() => {
        if (document.visibilityState === 'visible') void checkWeeklyReview()
      }, wait + 100)
  } finally {
    useCoachActivity.setState({ weekly: false })
  }
}
