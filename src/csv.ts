import { buildExerciseMap } from './data/exercises'
import { t } from './i18n'
import { useStore } from './store'
import { download } from './backup'
import { durationMinutes } from './utils'
import type { SetType } from './types'

const TYPE_NAME: Record<SetType, string> = {
  normal: t('Arbeitssatz'),
  warmup: t('Aufwärmsatz'),
  failure: t('Bis Versagen'),
  drop: t('Dropsatz'),
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Lokales Datum mit Uhrzeit, von Tabellenprogrammen lesbar. */
const localDateTime = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function cell(value: string | number | null | undefined) {
  if (value == null) return ''
  if (typeof value === 'number') return String(value)
  // Texte, die wie eine Formel beginnen, führt Excel sonst aus.
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value
  return /[";\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

/** Alle Trainings als CSV mit einer Zeile pro Satz (Gewicht immer in kg). */
export function exportCsv() {
  const s = useStore.getState()
  const exMap = buildExerciseMap(s.customExercises)
  const header = [
    t('Datum'),
    t('Training'),
    t('Ort'),
    t('Dauer (min)'),
    t('Übung'),
    t('Satz'),
    t('Satzart'),
    t('Gewicht (kg)'),
    t('Wiederholungen'),
    t('Zeit (s)'),
    t('Ruhezeit (s)'),
    t('Ausreisser'),
    t('Übungsnotiz'),
    t('Haftnotiz'),
    t('Trainingsnotiz'),
    t('RPE'),
    t('Bewertung (1–5)'),
    t('Energie (1–5)'),
    t('Rückmeldung'),
  ]
  const rows: (string | number | null | undefined)[][] = [header]
  for (const w of [...s.workouts].sort((a, b) => a.startedAt - b.startedAt)) {
    const minutes = durationMinutes(w)
    for (const e of w.exercises) {
      e.sets.forEach((set, i) => {
        rows.push([
          localDateTime(w.startedAt),
          w.name,
          w.location,
          minutes == null ? null : Math.round(minutes),
          exMap.get(e.exerciseId)?.name ?? e.exerciseId,
          i + 1,
          TYPE_NAME[set.type],
          set.weight == null ? null : Math.round(set.weight * 100) / 100,
          set.reps,
          set.seconds,
          e.restSeconds,
          set.outlier ? t('ja') : '',
          e.note,
          s.exercisePrefs[e.exerciseId]?.stickyNote,
          w.note,
          w.review?.rpe,
          w.review?.rating,
          w.review?.energy,
          w.review?.note,
        ])
      })
    }
  }
  // BOM, damit Excel die Umlaute richtig liest; Strichpunkt ist das hiesige Trennzeichen.
  const text = '\uFEFF' + rows.map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n'
  download(text, 'text/csv', `trainingsapp-export-${new Date().toISOString().slice(0, 10)}.csv`)
}
