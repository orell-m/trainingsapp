import { LOCALE, t } from '../i18n'
import { entryName } from '../data/exercises'
import { useMemo, useState } from 'react'
import { useExerciseMap, useStore } from '../store'
import type { Template } from '../types'
import { setsLabel } from '../utils'
import { routineSets, topGroups } from '../splitStats'
import { ExerciseDetail } from './ExerciseDetail'
import { ExerciseThumb } from './ExerciseThumb'

interface Props {
  template: Template
  onClose: () => void
  onEdit: () => void
  onStart: () => void
}

const relFmt = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'always' })
const dateFmt = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' })

/** "vor 3 Stunden", "vor 3 Tagen", ab 30 Tagen als Datum. */
function fmtAgo(timestamp: number) {
  const sec = (Date.now() - timestamp) / 1000
  if (sec < 60) return t('gerade eben')
  if (sec < 3600) return relFmt.format(-Math.floor(sec / 60), 'minute')
  if (sec < 86400) return relFmt.format(-Math.floor(sec / 3600), 'hour')
  if (sec < 86400 * 30) return relFmt.format(-Math.floor(sec / 86400), 'day')
  return dateFmt.format(timestamp)
}

/** Übersicht einer Routine vor dem Start: Übungen mit Set-Anzahl, letzte Durchführung. */
export function RoutinePreview({ template, onClose, onEdit, onStart }: Props) {
  const exMap = useExerciseMap()
  const lastDone = useStore((s) => s.workouts.find((w) => w.templateId === template.id)?.finishedAt ?? null)
  const [detail, setDetail] = useState<string | null>(null)
  const focus = useMemo(() => topGroups(routineSets(template, exMap)), [template, exMap])

  if (detail) return <ExerciseDetail exerciseId={detail} onClose={() => setDetail(null)} />

  return (
    <div className="overlay center" onClick={onClose}>
      <div className="preview" onClick={(e) => e.stopPropagation()}>
        <div className="preview-head">
          <button className="icon-btn close" aria-label={t('Schliessen')} onClick={onClose}>
            ✕
          </button>
          <h3>{template.name}</h3>
          <button className="text-btn" onClick={onEdit}>
            {t('Bearbeiten')}
          </button>
        </div>

        <p className="muted preview-last">{t('Zuletzt durchgeführt: {when}', { when: lastDone ? fmtAgo(lastDone) : t('noch nie') })}</p>

        {focus.length > 0 && <p className="preview-meta">{t('Schwerpunkt: {groups}', { groups: focus.map((x) => t(x.group)).join(', ') })}</p>}

        {template.location?.trim() && <p className="preview-meta">{t('Ort: {place}', { place: template.location })}</p>}
        {template.note?.trim() && <p className="preview-meta note">{template.note}</p>}

        <div className="preview-list">
          {template.exercises.length === 0 && <p className="empty">{t('Diese Routine hat noch keine Übungen.')}</p>}
          {template.exercises.map((e) => {
            const ex = exMap.get(e.exerciseId)
            return (
              <div key={e.id} className="picker-item">
                <div className="picker-main">
                  <ExerciseThumb exercise={ex} />
                  <span className="picker-text">
                    <strong>
                      {setsLabel(e.sets)} × {entryName(exMap, e)}
                    </strong>
                    <small>{ex && t(ex.muscle)}</small>
                  </span>
                </div>
                <button className="info-btn" aria-label={t('Details anzeigen')} onClick={() => setDetail(e.exerciseId)}>
                  ?
                </button>
              </div>
            )
          })}
        </div>

        <button className="btn-primary wide" onClick={onStart}>
          {t('Workout beginnen')}
        </button>
      </div>
    </div>
  )
}
