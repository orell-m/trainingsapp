import { t } from '../i18n'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ask, notice } from '../dialogs'
import { exerciseName } from '../data/exercises'
import { GRIPS, gripLabel, gripsOf } from '../data/variants'
import { useExerciseMap, useStore } from '../store'
import type { ExerciseEntry, RestTimer, SetEntry, SetType, WeightUnit } from '../types'
import { REST_OPTIONS, fmtNum, fmtRest, fmtSetShort, matchPrevious, restAfter, setBadge, uid } from '../utils'
import { unlockAudio } from '../sound'
import { toBlocks } from '../exerciseBlocks'
import { useLongPress } from '../useLongPress'
import type { LongPressPointer } from '../useLongPress'
import type { WarmupStep } from '../settings'
import { fmtWarmup } from '../warmupLabel'
import { BAR_TYPES, barWeight, calcPlates, fromUnit, resolvePrefs, toUnit, usesBar, warmupSchemes, warmupSets } from '../weights'
import { ExerciseDetail } from './ExerciseDetail'
import { ExercisePicker } from './ExercisePicker'
import { ExerciseThumb } from './ExerciseThumb'
import { ReorderSheet } from './ReorderSheet'
import { Icon } from './Icon'
import { NumInput } from './NumInput'
import type { NumInputHandle } from './NumInput'
import { NumPad } from './NumPad'
import { PlateCalculator } from './PlateCalculator'
import { RestSeparator } from './Rest'
import { Sheet, type SheetAction } from './Sheet'
import { SwipeToDelete } from './SwipeToDelete'

type SheetState =
  | { kind: 'set'; ei: number; si: number }
  | { kind: 'rest' | 'exercise' | 'warmup' | 'superset' | 'prefs' | 'unit' | 'bar' | 'grip'; ei: number }
  | null

interface Props {
  exercises: ExerciseEntry[]
  onChange: (next: ExerciseEntry[]) => void
  /** template: Routine bearbeiten; workout: laufendes Training mit Abhaken. */
  mode: 'template' | 'workout'
  previous: (exerciseId: string, grip?: string) => SetEntry[] | null
  rest?: RestTimer | null
  /** Einheit des ganzen Trainings; überschreibt die Einstellung der einzelnen Übung. */
  unit?: WeightUnit
  /** restSeconds ist 0, wenn innerhalb eines Supersatzes direkt die nächste Übung folgt. */
  onSetDone?: (set: SetEntry, restSeconds: number, done: boolean) => void
}

const SET_TYPES: { type: SetType; label: string }[] = [
  { type: 'normal', label: t('Normales Set') },
  { type: 'warmup', label: t('Aufwärm-Set (W)') },
  { type: 'failure', label: t('Bis zum Versagen (F)') },
  { type: 'drop', label: t('Dropset (D)') },
]

const SUPERSET_COLORS = ['#8b5cf6', '#f59e0b', '#10b981', '#ec4899', '#06b6d4']

// --- Supersatz-Hilfen --------------------------------------------------------

/** Hebt Gruppen mit weniger als zwei Übungen auf. */
function normalizeSupersets(list: ExerciseEntry[]) {
  const counts = new Map<string, number>()
  for (const e of list) if (e.supersetId) counts.set(e.supersetId, (counts.get(e.supersetId) ?? 0) + 1)
  return list.map((e) => (e.supersetId && counts.get(e.supersetId)! < 2 ? { ...e, supersetId: null } : e))
}

/** Fügt Übung j der Gruppe von Übung ei hinzu (oder umgekehrt) und stellt sie direkt dahinter. */
function joinSuperset(list: ExerciseEntry[], ei: number, j: number) {
  const a = list[ei]
  const b = list[j]
  const gid = a.supersetId ?? b.supersetId ?? uid()
  const merged = new Set([a.supersetId, b.supersetId].filter(Boolean))
  const tagged = list.map((e, i) =>
    i === ei || i === j || (e.supersetId && merged.has(e.supersetId)) ? { ...e, supersetId: gid } : e,
  )
  const members = tagged.filter((e) => e.supersetId === gid && e.id !== b.id)
  members.splice(members.findIndex((e) => e.id === a.id) + 1, 0, tagged[j])
  const firstIdx = tagged.findIndex((e) => e.supersetId === gid)
  const others = tagged.filter((e) => e.supersetId !== gid)
  const insertAt = tagged.slice(0, firstIdx).filter((e) => e.supersetId !== gid).length
  others.splice(insertAt, 0, ...members)
  return others
}

/**
 * Verschiebt Übung ei um eine Position, ohne Supersätze auseinanderzureissen:
 * Innerhalb eines Supersatzes wird mit dem Nachbarn getauscht. Sonst wandert der ganze
 * Block (Supersatz bzw. Einzelübung) am benachbarten Block vorbei. null, wenn nicht möglich.
 */
function moveExercise(list: ExerciseEntry[], ei: number, dir: -1 | 1): ExerciseEntry[] | null {
  const ex = list[ei]
  const neighbor = list[ei + dir]
  if (!ex || !neighbor) return null

  if (ex.supersetId && neighbor.supersetId === ex.supersetId) {
    const next = [...list]
    ;[next[ei], next[ei + dir]] = [next[ei + dir], next[ei]]
    return next
  }

  const blocks = toBlocks(list)
  const bi = blocks.findIndex((b) => b.includes(ex))
  const bj = bi + dir
  if (bj < 0 || bj >= blocks.length) return null
  ;[blocks[bi], blocks[bj]] = [blocks[bj], blocks[bi]]
  return blocks.flat()
}

/** Mitwachsendes, mehrzeiliges Textfeld. */
export function NoteField({
  value,
  placeholder,
  autoFocus,
  className,
  onChange,
  onBlur,
}: {
  value: string
  placeholder: string
  autoFocus?: boolean
  className: string
  onChange: (v: string) => void
  onBlur: () => void
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])
  return (
    <textarea
      ref={ref}
      rows={1}
      className={className}
      value={value}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
    />
  )
}

export function ExerciseList({ exercises, onChange, mode, previous, rest, unit: unitOverride, onSetDone }: Props) {
  const exMap = useExerciseMap()
  const allPrefs = useStore((s) => s.exercisePrefs)
  const setPref = useStore((s) => s.setExercisePref)
  const stopRest = useStore((s) => s.stopRest)
  const warmupMethod = useStore((s) => s.settings.warmupMethod)
  const customWarmup = useStore((s) => s.settings.customWarmup)
  const [sheet, setSheet] = useState<SheetState>(null)
  const [shake, setShake] = useState<string | null>(null)
  const [detail, setDetail] = useState<{ id: string; grip?: string } | null>(null)
  const [reorder, setReorder] = useState<{ id: string; pointer: LongPressPointer } | null>(null)
  const bindTitle = useLongPress<string>((id, pointer) => setReorder({ id, pointer }))
  const [replaceFor, setReplaceFor] = useState<number | null>(null)
  const [plateFor, setPlateFor] = useState<{ ei: number; si: number } | null>(null)
  const [noteOpen, setNoteOpen] = useState<string | null>(null)
  const [stickyOpen, setStickyOpen] = useState<string | null>(null)
  const [focusedWeight, setFocusedWeight] = useState<string | null>(null)
  // Eigener Zahlenblock (nur Touch-Geräte): welches Feld gerade aktiv ist
  const [coarse] = useState(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches)
  const [pad, setPad] = useState<{ decimal: boolean } | null>(null)
  const padHandle = useRef<NumInputHandle | null>(null)

  const openPad = (el: HTMLInputElement, decimal: boolean) => {
    if (!coarse) return
    setPad({ decimal })
    // Set über dem Zahlenblock sichtbar machen (nach dem Rendern, wenn die Höhe des Blocks feststeht)
    window.setTimeout(() => {
      const row = el.closest('.set-row')
      const padEl = document.querySelector('.numpad')
      if (!row || !padEl) return
      const limit = padEl.getBoundingClientRect().top - 56 // Platz für Scheibenrechner-Hinweis
      const r = row.getBoundingClientRect()
      if (r.bottom > limit) window.scrollBy({ top: r.bottom - limit, behavior: 'smooth' })
      else if (r.top < 60) window.scrollBy({ top: r.top - 60, behavior: 'smooth' })
    }, 30)
  }
  const closePad = () => {
    // Beim Wechsel zwischen zwei Feldern kommt der Fokus gleich zurück: dann offen lassen
    window.setTimeout(() => {
      if (!(document.activeElement as HTMLElement | null)?.hasAttribute('data-numpad')) setPad(null)
    }, 0)
  }

  // Tippen ausserhalb von Feldern und Zahlenblock schliesst den Block (iOS nimmt den Fokus dabei nicht immer weg)
  useEffect(() => {
    if (!pad) return
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('.numpad, [data-numpad]')) return
      ;(document.activeElement as HTMLElement | null)?.blur()
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [pad])

  const prefsOf = (exerciseId: string) => {
    const p = resolvePrefs(exMap.get(exerciseId), allPrefs[exerciseId])
    return unitOverride ? { ...p, unit: unitOverride } : p
  }
  const nameOf = (exerciseId: string) => exerciseName(exMap, exerciseId)

  const updateEx = (ei: number, fn: (e: ExerciseEntry) => ExerciseEntry) =>
    onChange(exercises.map((e, i) => (i === ei ? fn(e) : e)))

  const updateSet = (ei: number, si: number, patch: Partial<SetEntry>) =>
    updateEx(ei, (e) => ({ ...e, sets: e.sets.map((s, j) => (j === si ? { ...s, ...patch } : s)) }))

  const addSet = (ei: number) =>
    updateEx(ei, (e) => {
      const last = e.sets.at(-1)
      const s: SetEntry = {
        id: uid(),
        type: 'normal',
        weight: last?.weight ?? null,
        reps: last?.reps ?? null,
        seconds: last?.seconds ?? null,
        done: false,
      }
      return { ...e, sets: [...e.sets, s] }
    })

  const removeSet = (ei: number, si: number) => {
    const id = exercises[ei]?.sets[si]?.id
    if (id && rest?.setId === id) stopRest()
    updateEx(ei, (e) => ({ ...e, sets: e.sets.filter((_, j) => j !== si) }))
  }

  const moveEx = (ei: number, dir: -1 | 1) => {
    const next = moveExercise(exercises, ei, dir)
    if (next) onChange(next)
  }

  const removeEx = (ei: number) => onChange(normalizeSupersets(exercises.filter((_, i) => i !== ei)))

  const leaveSuperset = (ei: number) =>
    onChange(normalizeSupersets(exercises.map((e, i) => (i === ei ? { ...e, supersetId: null } : e))))

  const addWarmups = (ei: number, scheme: WarmupStep[]) => {
    const ex = exercises[ei]
    const { unit, bar } = prefsOf(ex.exerciseId)
    const working =
      ex.sets.find((s) => s.type !== 'warmup')?.weight ??
      previous(ex.exerciseId, ex.grip)?.find((s) => s.type !== 'warmup')?.weight ??
      null
    updateEx(ei, (e) => ({
      ...e,
      sets: [...warmupSets(working, scheme, unit, bar), ...e.sets.filter((s) => s.type !== 'warmup')],
    }))
  }

  const replaceExercise = (ei: number, exerciseId: string) =>
    updateEx(ei, (e) => ({
      ...e,
      exerciseId,
      grip: undefined,
      sets: e.sets.map((s) => ({ ...s, weight: null, reps: null, seconds: null, done: false })),
    }))

  const toggleDone = (ei: number, si: number) => {
    const ex = exercises[ei]
    const s = ex.sets[si]
    const prev = matchPrevious(ex.sets, previous(ex.exerciseId, ex.grip))[si]
    const done = !s.done
    const time = exMap.get(ex.exerciseId)?.tracking === 'time'
    const patch: Partial<SetEntry> = { done }
    if (done) {
      if (time) {
        patch.seconds = s.seconds ?? prev?.seconds ?? null
      } else {
        patch.weight = s.weight ?? prev?.weight ?? null
        patch.reps = s.reps ?? prev?.reps ?? null
      }
      if ((time ? patch.seconds : patch.reps) == null) {
        setShake(s.id)
        setTimeout(() => setShake(null), 400)
        return
      }
      unlockAudio()
    }
    updateSet(ei, si, patch)
    // Im Supersatz geht es ohne Pause direkt zur nächsten Übung der Gruppe.
    const nextInGroup = !!ex.supersetId && exercises[ei + 1]?.supersetId === ex.supersetId
    onSetDone?.({ ...s, ...patch }, nextInGroup ? 0 : restAfter(ex.sets, si, ex.restSeconds), done)
  }

  // Supersatz-Beschriftung: Buchstabe und Farbe in Reihenfolge des ersten Auftretens.
  const groups = new Map<string, { letter: string; color: string }>()
  for (const e of exercises) {
    if (e.supersetId && !groups.has(e.supersetId)) {
      const n = groups.size
      groups.set(e.supersetId, {
        letter: String.fromCharCode(65 + (n % 26)),
        color: SUPERSET_COLORS[n % SUPERSET_COLORS.length],
      })
    }
  }

  // --- Sheets ----------------------------------------------------------------
  let sheetProps: { title?: string; actions: SheetAction[] } | null = null
  const ex = sheet ? exercises[sheet.ei] : undefined
  if (sheet && ex) {
    const { ei } = sheet
    const prefs = prefsOf(ex.exerciseId)
    switch (sheet.kind) {
      case 'set': {
        const { si } = sheet
        const current = ex.sets[si]
        if (!current) break
        sheetProps = {
          title: `Set ${si + 1}`,
          actions: [
            ...SET_TYPES.map((x) => ({
              label: x.label,
              selected: current.type === x.type,
              onClick: () => updateSet(ei, si, { type: x.type }),
            })),
            ...(prefs.bar.id !== 'none'
              ? [{ label: t('Scheibenrechner'), onClick: () => setPlateFor({ ei, si }) }]
              : []),
            ...(mode === 'workout'
              ? [
                  {
                    label: current.outlier ? t('Ausreisser-Markierung entfernen') : t('Als Ausreisser markieren'),
                    onClick: () => updateSet(ei, si, { outlier: current.outlier ? undefined : true }),
                  },
                ]
              : []),
            { label: t('Set löschen'), danger: true, onClick: () => removeSet(ei, si) },
          ],
        }
        break
      }
      case 'rest':
        sheetProps = {
          title: t('Ruhezeit'),
          actions: REST_OPTIONS.map((sec) => ({
            label: sec === 0 ? t('Keine Pause') : fmtRest(sec),
            selected: ex.restSeconds === sec,
            onClick: () => updateEx(ei, (e) => ({ ...e, restSeconds: sec })),
          })),
        }
        break
      case 'warmup':
        sheetProps = {
          title: t('Warm-up-Sets (ersetzt bestehende W-Sets)'),
          actions: warmupSchemes(warmupMethod, customWarmup).map((scheme) => ({
            label: fmtWarmup(scheme),
            onClick: () => addWarmups(ei, scheme),
          })),
        }
        break
      case 'superset': {
        const candidates = exercises.map((e, i) => ({ e, i })).filter(({ i }) => i !== ei)
        sheetProps = {
          title: t('Supersatz mit …'),
          actions: candidates.map(({ e, i }) => ({
            label: `${nameOf(e.exerciseId)}${e.supersetId ? ` (${t('Supersatz')} ${groups.get(e.supersetId)?.letter})` : ''}`,
            onClick: () => onChange(joinSuperset(exercises, ei, i)),
          })),
        }
        break
      }
      case 'prefs':
        sheetProps = {
          title: t('Präferenzen'),
          actions: [
            ...(unitOverride
              ? []
              : [{ label: t('Gewichtseinheit'), icon: 'scale' as const, detail: prefs.unit, onClick: () => setSheet({ kind: 'unit', ei }) }]),
            ...(usesBar(exMap.get(ex.exerciseId))
              ? [{ label: t('Bar-Typ'), icon: 'bar' as const, detail: prefs.bar.label, onClick: () => setSheet({ kind: 'bar', ei }) }]
              : []),
          ],
        }
        break
      case 'unit':
        sheetProps = {
          title: t('Gewichtseinheit'),
          actions: (['kg', 'lbs'] as WeightUnit[]).map((u) => ({
            label: u,
            selected: prefs.unit === u,
            onClick: () => setPref(ex.exerciseId, { unit: u }),
          })),
        }
        break
      case 'bar':
        sheetProps = {
          title: t('Bar-Typ (für den Scheibenrechner)'),
          actions: BAR_TYPES.map((b) => ({
            label: b.id === 'none' ? b.label : `${b.label} (${barWeight(b, prefs.unit)} ${prefs.unit})`,
            selected: prefs.bar.id === b.id,
            onClick: () => setPref(ex.exerciseId, { bar: b.id }),
          })),
        }
        break
      case 'grip':
        sheetProps = {
          title: t('Griff'),
          actions: [
            ...gripsOf(ex.exerciseId).map((g) => ({
              label: GRIPS[g],
              selected: ex.grip === g,
              onClick: () => updateEx(ei, (e) => ({ ...e, grip: g })),
            })),
            ...(ex.grip ? [{ label: t('Ohne Angabe'), onClick: () => updateEx(ei, (e) => ({ ...e, grip: undefined })) }] : []),
          ],
        }
        break
      case 'exercise':
        sheetProps = {
          title: nameOf(ex.exerciseId),
          actions: [
            {
              label: ex.note?.trim() ? t('Notiz bearbeiten') : t('Notiz hinzufügen'),
              icon: 'note',
              onClick: () => setNoteOpen(ex.id),
            },
            {
              label: prefs.stickyNote ? t('Haftnotiz bearbeiten') : t('Haftnotiz hinzufügen'),
              icon: 'pin',
              onClick: () => setStickyOpen(ex.id),
            },
            ...(gripsOf(ex.exerciseId).length
              ? [{ label: t('Griff'), icon: 'grip' as const, detail: gripLabel(ex.grip) ?? '', onClick: () => setSheet({ kind: 'grip', ei }) }]
              : []),
            ...(exMap.get(ex.exerciseId)?.tracking === 'time'
              ? []
              : [{ label: t('Warm-up-Sets hinzufügen'), icon: 'warmup' as const, onClick: () => setSheet({ kind: 'warmup', ei }) }]),
            {
              label: t('Ruhezeiten aktualisieren'),
              icon: 'timer',
              detail: fmtRest(ex.restSeconds),
              onClick: () => setSheet({ kind: 'rest', ei }),
            },
            { label: t('Übung ersetzen'), icon: 'replace', onClick: () => setReplaceFor(ei) },
            ex.supersetId
              ? { label: t('Supersatz auflösen'), icon: 'superset', onClick: () => leaveSuperset(ei) }
              : {
                  label: t('Supersatz erstellen'),
                  icon: 'superset',
                  onClick: () => (exercises.length > 1 ? setSheet({ kind: 'superset', ei }) : void notice(t('Füge zuerst eine weitere Übung hinzu.'))),
                },
            { label: t('Präferenzen'), icon: 'sliders', detail: '', onClick: () => setSheet({ kind: 'prefs', ei }) },
            { label: t('Ausführung anzeigen'), icon: 'info', onClick: () => setDetail({ id: ex.exerciseId, grip: ex.grip }) },
            ...(ei > 0 ? [{ label: t('Nach oben verschieben'), icon: 'up' as const, onClick: () => moveEx(ei, -1) }] : []),
            ...(ei < exercises.length - 1
              ? [{ label: t('Nach unten verschieben'), icon: 'down' as const, onClick: () => moveEx(ei, 1) }]
              : []),
            { label: t('Übung löschen'), icon: 'close', danger: true, onClick: () => removeEx(ei) },
          ],
        }
        break
    }
  }

  // --- Darstellung -------------------------------------------------------------
  return (
    <>
      {exercises.map((ex, ei) => {
        const prev = matchPrevious(ex.sets, previous(ex.exerciseId, ex.grip))
        const prefs = prefsOf(ex.exerciseId)
        const { unit, bar } = prefs
        const group = ex.supersetId ? groups.get(ex.supersetId) : undefined
        const showNote = !!ex.note?.trim() || noteOpen === ex.id
        const showSticky = !!prefs.stickyNote || stickyOpen === ex.id
        const time = exMap.get(ex.exerciseId)?.tracking === 'time'
        const allDone = ex.sets.length > 0 && ex.sets.every((s) => s.done)

        return (
          <section
            className={`exercise${group ? ' in-superset' : ''}${mode === 'workout' && allDone ? ' all-done' : ''}`}
            key={ex.id}
            style={group ? ({ '--group-color': group.color } as React.CSSProperties) : undefined}
          >
            {group && <div className="superset-label">
              {t('Supersatz')} {group.letter}
            </div>}
            <div className="exercise-head">
              <button className="exercise-title" {...bindTitle(ex.id, () => setDetail({ id: ex.exerciseId, grip: ex.grip }))}>
                <ExerciseThumb exercise={exMap.get(ex.exerciseId)} />
                <h3>{nameOf(ex.exerciseId)}</h3>
                {mode === 'workout' && allDone && (
                  <span className="done-mark" role="img" aria-label={t('Übung fertig')}>
                    ✓
                  </span>
                )}
              </button>
              <button className="icon-btn" aria-label={t('Übungsoptionen')} onClick={() => setSheet({ kind: 'exercise', ei })}>
                •••
              </button>
            </div>
            {gripsOf(ex.exerciseId).length > 0 && (
              <button className={`grip-chip${ex.grip ? '' : ' empty'}`} onClick={() => setSheet({ kind: 'grip', ei })}>
                {ex.grip ? t('Griff: {grip}', { grip: GRIPS[ex.grip] ?? ex.grip }) : t('Griff wählen')}
                <span aria-hidden="true"> ▾</span>
              </button>
            )}

            {showSticky && (
              <div className="sticky-note">
                <Icon name="pin" size={16} />
                <NoteField
                  className="sticky-input"
                  value={prefs.stickyNote}
                  placeholder={t('Haftnotiz – erscheint überall bei dieser Übung')}
                  autoFocus={stickyOpen === ex.id}
                  onChange={(v) => setPref(ex.exerciseId, { stickyNote: v })}
                  onBlur={() => setStickyOpen(null)}
                />
              </div>
            )}

            {showNote && (
              <NoteField
                className="note-input"
                value={ex.note ?? ''}
                placeholder={t('Notiz hinzufügen …')}
                autoFocus={noteOpen === ex.id}
                onChange={(v) => updateEx(ei, (e) => ({ ...e, note: v }))}
                onBlur={() => {
                  setNoteOpen(null)
                  if (ex.note !== undefined && !ex.note.trim()) updateEx(ei, (e) => ({ ...e, note: undefined }))
                }}
              />
            )}

            <div className="set-row header">
              <span>Set</span>
              <span>{t('Vorherige')}</span>
              {time ? (
                <span className="span-2">{t('Zeit (Sek.)')}</span>
              ) : (
                <>
                  <span>{unit}</span>
                  <span>{t('Wiederh.')}</span>
                </>
              )}
              <span>{mode === 'workout' ? '✓' : ''}</span>
            </div>

            {ex.sets.map((s, si) => {
              const badge = setBadge(ex.sets, si)
              const p = prev[si]
              const shownWeight = toUnit(s.weight ?? (mode === 'workout' ? p?.weight : null), unit)
              const plates =
                focusedWeight === s.id && bar.id !== 'none' && shownWeight != null
                  ? calcPlates(shownWeight, bar, unit)
                  : null
              return (
                <div key={s.id}>
                  <SwipeToDelete onDelete={() => removeSet(ei, si)}>
                  <div className={`set-row${s.done ? ' done' : ''}${s.outlier ? ' outlier' : ''}`}>
                    <button className={`badge ${badge.cls}`} onClick={() => setSheet({ kind: 'set', ei, si })}>
                      {badge.label}
                    </button>
                    <button
                      className="prev"
                      disabled={!p}
                      onClick={() => p && updateSet(ei, si, { weight: p.weight, reps: p.reps, seconds: p.seconds ?? null })}
                    >
                      {p ? fmtSetShort(p, unit) : '—'}
                    </button>
                    {time ? (
                      <NumInput
                        className="cell span-2"
                        value={s.seconds ?? null}
                        placeholder={mode === 'workout' ? p?.seconds : null}
                        onChange={(v) => updateSet(ei, si, { seconds: v })}
                        step={5}
                        noKeyboard={coarse}
                        handleRef={padHandle}
                        onFocus={(el) => openPad(el, false)}
                        onBlur={closePad}
                      />
                    ) : (
                      <>
                        <NumInput
                          className="cell"
                          decimal
                          value={toUnit(s.weight, unit)}
                          placeholder={mode === 'workout' ? toUnit(p?.weight, unit) : null}
                          onChange={(v) => updateSet(ei, si, { weight: fromUnit(v, unit) })}
                          step={unit === 'kg' ? 2.5 : 5}
                          noKeyboard={coarse}
                          handleRef={padHandle}
                          onFocus={(el) => {
                            setFocusedWeight(s.id)
                            openPad(el, true)
                          }}
                          onBlur={() => {
                            setFocusedWeight((f) => (f === s.id ? null : f))
                            closePad()
                          }}
                        />
                        <NumInput
                          className="cell"
                          value={s.reps}
                          placeholder={mode === 'workout' ? p?.reps : null}
                          onChange={(v) => updateSet(ei, si, { reps: v })}
                          noKeyboard={coarse}
                          handleRef={padHandle}
                          onFocus={(el) => openPad(el, false)}
                          onBlur={closePad}
                        />
                      </>
                    )}
                    {mode === 'workout' ? (
                      <button
                        className={`check${s.done ? ' on' : ''}${shake === s.id ? ' shake' : ''}`}
                        aria-label={t('Set abhaken')}
                        onClick={() => toggleDone(ei, si)}
                      >
                        ✓
                      </button>
                    ) : (
                      <button className="remove" aria-label={t('Set löschen')} onClick={() => removeSet(ei, si)}>
                        —
                      </button>
                    )}
                  </div>
                  </SwipeToDelete>
                  {s.outlier && <div className="outlier-hint">{t('Ausreisser – zählt in keiner Auswertung')}</div>}
                  {plates && (
                    <div className="plate-hint">
                      {plates.perSide.length
                        ? t('Pro Seite: {plates}', { plates: plates.perSide.map(fmtNum).join(' + ') })
                        : t('Nur die Stange')}{' '}
                      ({bar.label} {fmtNum(barWeight(bar, unit))} {unit})
                      {plates.remainder > 0 && ` · ${t('{weight} nicht ladbar', { weight: `${fmtNum(plates.remainder)} ${unit}` })}`}
                    </div>
                  )}
                  {restAfter(ex.sets, si, ex.restSeconds) > 0 && (
                    <RestSeparator
                      seconds={ex.restSeconds}
                      rest={rest?.setId === s.id ? rest : null}
                      onClick={() => setSheet({ kind: 'rest', ei })}
                    />
                  )}
                </div>
              )
            })}

            <button className="add-set" onClick={() => addSet(ei)}>
              + Set ({fmtRest(ex.restSeconds)})
            </button>
          </section>
        )
      })}

      {pad && (
        <>
          <div className="numpad-spacer" aria-hidden="true" />
          <NumPad
            decimal={pad.decimal}
            onKey={(k) => padHandle.current?.key(k)}
            onStep={(d) => padHandle.current?.step(d)}
            onDone={() => (document.activeElement as HTMLElement | null)?.blur()}
          />
        </>
      )}
      {sheetProps && <Sheet {...sheetProps} onClose={() => setSheet(null)} />}
      {reorder && (
        <ReorderSheet
          exercises={exercises}
          highlightId={reorder.id}
          initialDrag={reorder.pointer}
          groups={groups}
          onChange={onChange}
          onClose={() => setReorder(null)}
        />
      )}
      {detail && <ExerciseDetail exerciseId={detail.id} grip={detail.grip} onClose={() => setDetail(null)} />}
      {replaceFor !== null && (
        <ExercisePicker
          single
          onClose={() => setReplaceFor(null)}
          onAdd={async ([id]) => {
            const ei = replaceFor
            setReplaceFor(null)
            if (!id) return
            // Abgehakte Sets gehören zur alten Übung und werden beim Ersetzen geleert.
            const done = exercises[ei]?.sets.filter((s) => s.done).length ?? 0
            if (
              done > 0 &&
              !(await ask(t('{n} abgehakte(s) Set(s) werden geleert. Übung trotzdem ersetzen?', { n: done }), {
                confirmLabel: t('Ersetzen'),
                danger: true,
              }))
            )
              return
            replaceExercise(ei, id)
          }}
        />
      )}
      {plateFor &&
        (() => {
          const e = exercises[plateFor.ei]
          const s = e?.sets[plateFor.si]
          if (!e || !s) return null
          const { unit, bar } = prefsOf(e.exerciseId)
          const kg = s.weight ?? matchPrevious(e.sets, previous(e.exerciseId, e.grip))[plateFor.si]?.weight ?? null
          return <PlateCalculator total={toUnit(kg, unit)} unit={unit} bar={bar} onClose={() => setPlateFor(null)} />
        })()}
    </>
  )
}
