import { useCallback, useMemo } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { EXERCISES, LEGACY_IDS, isHidden, splitLegGroup, splitOldGroup } from './data/exercises'
import type {
  Exercise,
  ExerciseEntry,
  ExercisePrefs,
  RestTimer,
  SetEntry,
  Folder,
  Goal,
  GoalFocus,
  Template,
  Workout,
  WorkoutReview,
} from './types'
import type { BackupData } from './backup'
import { cleanWorkoutText } from './legacyNotes'
import { uid } from './utils'

export type CustomExerciseInput = Pick<Exercise, 'name' | 'muscle' | 'equipment' | 'description' | 'photoId' | 'tracking'>

const customExercise = (id: string, data: CustomExerciseInput): Exercise => ({
  ...data,
  id,
  custom: true,
  category: null,
  level: null,
  primary: [],
  secondary: [],
  images: [],
})

/** Prüft, ob eine Übung in einer Routine, im Verlauf oder im laufenden Training vorkommt. */
export const isExerciseUsed = (s: Pick<State, 'templates' | 'workouts' | 'active'>, exerciseId: string) =>
  [...s.templates, ...s.workouts, ...(s.active ? [s.active] : [])].some((x) =>
    x.exercises.some((e) => e.exerciseId === exerciseId),
  )

interface State {
  customExercises: Exercise[]
  templates: Template[]
  folders: Folder[]
  /** Trainingsziele mit Zeitraum; das aktuelle hat kein Ende. */
  goals: Goal[]
  /** Abgeschlossene Trainings, neuestes zuerst. */
  workouts: Workout[]
  active: Workout | null
  rest: RestTimer | null
  /** Haftnotiz, Einheit und Bar-Typ pro Übung. */
  exercisePrefs: Record<string, ExercisePrefs>
  /** Name im Profil (leer, wenn nicht gesetzt). */
  profileName: string
  /** Zeitpunkt des letzten Exports (null: noch nie). */
  lastBackupAt: number | null
  /** Zeitpunkt, an dem die Sicherungs-Erinnerung zuletzt auf später verschoben wurde. */
  backupSnoozedAt: number | null

  markBackup: () => void
  snoozeBackupReminder: () => void

  setProfileName: (name: string) => void
  /** Setzt ein neues Ziel; das bisherige aktuelle Ziel endet jetzt. */
  setGoal: (input: { focus: GoalFocus; text?: string; note?: string }) => void
  /** Ändert ein vorhandenes Ziel (Korrektur, Daten, Text). */
  updateGoal: (id: string, patch: Partial<Pick<Goal, 'focus' | 'text' | 'note' | 'startedAt' | 'endedAt'>>) => void
  deleteGoal: (id: string) => void
  setExercisePref: (exerciseId: string, patch: ExercisePrefs) => void
  addCustomExercise: (data: CustomExerciseInput) => Exercise
  updateCustomExercise: (id: string, data: CustomExerciseInput) => void
  deleteCustomExercise: (id: string) => void
  saveTemplate: (t: Template) => void
  deleteTemplate: (id: string) => void
  saveFolder: (f: Folder) => void
  /** Löscht den Ordner samt seinen Routinen (Trainings im Verlauf bleiben). */
  deleteFolder: (id: string) => void
  /** Macht den Ordner zum aktiven (id null: keiner ist aktiv). */
  setActiveFolder: (id: string | null) => void
  moveTemplate: (templateId: string, folderId: string | null) => void
  duplicateFolder: (id: string) => string | null
  startWorkout: (templateId: string | null) => void
  updateActive: (fn: (w: Workout) => Workout) => void
  /** review: null, wenn die Review übersprungen wurde. */
  finishWorkout: (updateTemplate: boolean, review?: WorkoutReview | null) => void
  discardWorkout: () => void
  deleteWorkout: (id: string) => void
  /** Ersetzt ein abgeschlossenes Training; nicht abgehakte Sets und leere Übungen fallen weg. */
  updateWorkout: (workout: Workout) => void
  /** Fügt Daten aus einer Sicherung hinzu; vorhandene IDs bleiben unverändert. */
  importData: (data: Pick<BackupData, 'templates' | 'folders' | 'goals' | 'workouts' | 'customExercises' | 'exercisePrefs'>) => {
    templates: number
    workouts: number
  }
  startRest: (setId: string, seconds: number) => void
  adjustRest: (deltaSeconds: number) => void
  stopRest: () => void
}

/** Tiefe Kopie mit neuen IDs; done wird zurückgesetzt. */
export const cloneExercises = (exercises: ExerciseEntry[]): ExerciseEntry[] =>
  exercises.map((e) => ({
    ...e,
    id: uid(),
    sets: e.sets.map((s) => ({ ...s, id: uid(), done: false })),
  }))

export const newExercise = (exerciseId: string): ExerciseEntry => ({
  id: uid(),
  exerciseId,
  restSeconds: 120,
  sets: [{ id: uid(), type: 'normal', weight: null, reps: null, done: false }],
})

const signature = (exercises: ExerciseEntry[]) =>
  JSON.stringify(
    exercises.map((e) => [
      e.exerciseId,
      e.restSeconds,
      e.note?.trim() ?? '',
      e.supersetId ?? null,
      e.sets.map((s) => [s.type, s.weight, s.reps, s.seconds ?? null]),
    ]),
  )

export const templateDiffers = (t: Template, w: Workout) => signature(t.exercises) !== signature(w.exercises)

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      customExercises: [],
      templates: [],
      folders: [],
      goals: [],
      workouts: [],
      active: null,
      rest: null,
      exercisePrefs: {},
      profileName: '',
      lastBackupAt: null,
      backupSnoozedAt: null,

      markBackup: () => set({ lastBackupAt: Date.now() }),
      snoozeBackupReminder: () => set({ backupSnoozedAt: Date.now() }),

      setProfileName: (profileName) => set({ profileName }),

      setGoal: ({ focus, text, note }) =>
        set((s) => {
          const now = Date.now()
          const ended = s.goals.map((g) => (g.endedAt == null ? { ...g, endedAt: Math.max(now, g.startedAt) } : g))
          const goal: Goal = {
            id: uid(),
            focus,
            text: text?.trim() || undefined,
            note: note?.trim() || undefined,
            startedAt: now,
            endedAt: null,
          }
          return { goals: [...ended, goal] }
        }),

      updateGoal: (id, patch) =>
        set((s) => ({
          goals: s.goals.map((g) => {
            if (g.id !== id) return g
            const next = { ...g, ...patch }
            if (patch.text !== undefined) next.text = patch.text.trim() || undefined
            if (patch.note !== undefined) next.note = patch.note.trim() || undefined
            // Das Ende liegt nie vor dem Beginn.
            if (next.endedAt != null && next.endedAt < next.startedAt) next.endedAt = next.startedAt
            return next
          }),
        })),

      deleteGoal: (id) => set((s) => ({ goals: s.goals.filter((g) => g.id !== id) })),

      setExercisePref: (exerciseId, patch) =>
        set((s) => {
          const merged: ExercisePrefs = { ...s.exercisePrefs[exerciseId], ...patch }
          if (!merged.stickyNote?.trim()) delete merged.stickyNote
          const next = { ...s.exercisePrefs }
          if (Object.keys(merged).length) next[exerciseId] = merged
          else delete next[exerciseId]
          return { exercisePrefs: next }
        }),

      addCustomExercise: (data) => {
        const ex = customExercise('custom-' + uid(), data)
        set((s) => ({ customExercises: [...s.customExercises, ex] }))
        return ex
      },

      updateCustomExercise: (id, data) =>
        set((s) => ({
          customExercises: s.customExercises.map((e) => (e.id === id ? customExercise(id, data) : e)),
        })),

      deleteCustomExercise: (id) =>
        set((s) => {
          // Haftnotiz, Einheit und Bar-Typ der gelöschten Übung nicht als Leiche liegen lassen.
          const { [id]: _removed, ...exercisePrefs } = s.exercisePrefs
          return { customExercises: s.customExercises.filter((e) => e.id !== id), exercisePrefs }
        }),

      saveTemplate: (t) =>
        set((s) => ({
          templates: s.templates.some((x) => x.id === t.id)
            ? s.templates.map((x) => (x.id === t.id ? t : x))
            : [...s.templates, t],
        })),

      deleteTemplate: (id) => set((s) => ({ templates: s.templates.filter((t) => t.id !== id) })),

      saveFolder: (f) =>
        set((s) => ({
          folders: s.folders.some((x) => x.id === f.id) ? s.folders.map((x) => (x.id === f.id ? f : x)) : [...s.folders, f],
        })),

      deleteFolder: (id) =>
        set((s) => ({
          folders: s.folders.filter((f) => f.id !== id),
          templates: s.templates.filter((t) => t.folderId !== id),
        })),

      setActiveFolder: (id) => set((s) => ({ folders: s.folders.map((f) => ({ ...f, active: f.id === id })) })),

      moveTemplate: (templateId, folderId) =>
        set((s) => ({ templates: s.templates.map((t) => (t.id === templateId ? { ...t, folderId } : t)) })),

      duplicateFolder: (id) => {
        const s = get()
        const src = s.folders.find((f) => f.id === id)
        if (!src) return null
        const copy: Folder = { id: uid(), name: `${src.name} (Kopie)`, createdAt: Date.now() }
        const now = Date.now()
        const templates = s.templates
          .filter((t) => t.folderId === id)
          .map((t) => ({ ...t, id: uid(), folderId: copy.id, exercises: cloneExercises(t.exercises), createdAt: now, updatedAt: now }))
        set({ folders: [...s.folders, copy], templates: [...s.templates, ...templates] })
        return copy.id
      },

      startWorkout: (templateId) => {
        const tpl = get().templates.find((t) => t.id === templateId)
        set({
          rest: null,
          active: {
            id: uid(),
            templateId: tpl?.id ?? null,
            name: tpl?.name ?? 'Training',
            note: tpl?.note,
            location: tpl?.location,
            startedAt: Date.now(),
            finishedAt: null,
            exercises: tpl ? cloneExercises(tpl.exercises) : [],
          },
        })
      },

      updateActive: (fn) => set((s) => (s.active ? { active: fn(s.active) } : {})),

      finishWorkout: (updateTemplate, review) => {
        const w = get().active
        if (!w) return
        const finished: Workout = {
          ...w,
          note: w.note?.trim() || undefined,
          location: w.location?.trim() || undefined,
          finishedAt: Date.now(),
          review: review ? { ...review, note: review.note?.trim() || null } : undefined,
          exercises: w.exercises
            .map((e) => ({ ...e, sets: e.sets.filter((x) => x.done) }))
            .filter((e) => e.sets.length > 0),
        }
        set((s) => ({
          active: null,
          rest: null,
          workouts: [finished, ...s.workouts],
          templates:
            updateTemplate && w.templateId
              ? s.templates.map((t) =>
                  t.id === w.templateId
                    ? {
                        ...t,
                        exercises: cloneExercises(w.exercises),
                        note: w.note?.trim() || undefined,
                        location: w.location?.trim() || undefined,
                        updatedAt: Date.now(),
                      }
                    : t,
                )
              : s.templates,
        }))
      },

      discardWorkout: () => set({ active: null, rest: null }),

      deleteWorkout: (id) => set((s) => ({ workouts: s.workouts.filter((w) => w.id !== id) })),

      updateWorkout: (w) =>
        set((s) => {
          const cleaned: Workout = {
            ...w,
            note: w.note?.trim() || undefined,
            location: w.location?.trim() || undefined,
            review: w.review ? { ...w.review, note: w.review.note?.trim() || null } : undefined,
            exercises: w.exercises
              .map((e) => ({ ...e, sets: e.sets.filter((x) => x.done) }))
              .filter((e) => e.sets.length > 0),
          }
          return {
            workouts: s.workouts.map((x) => (x.id === w.id ? cleaned : x)).sort((a, b) => b.startedAt - a.startedAt),
          }
        }),

      importData: (data) => {
        const s = get()
        const fresh = <T extends { id: string }>(existing: T[], incoming: T[]) => {
          const ids = new Set(existing.map((x) => x.id))
          return incoming.filter((x) => !ids.has(x.id))
        }
        const key = (name: string) => name.trim().toLowerCase()

        // Eigene Übungen mit gleichem Namen wie schon vorhandene werden nicht doppelt angelegt;
        // Verweise in importierten Trainings und Routinen zeigen dann auf die vorhandene Übung.
        const byName = new Map(s.customExercises.map((e) => [key(e.name), e.id]))
        const remap = new Map<string, string>()
        const newCustom: Exercise[] = []
        for (const e of fresh(s.customExercises, data.customExercises)) {
          const same = byName.get(key(e.name))
          if (same) remap.set(e.id, same)
          else {
            byName.set(key(e.name), e.id)
            newCustom.push(e)
          }
        }
        const fix = <T extends { exercises: ExerciseEntry[] }>(x: T): T =>
          remap.size
            ? { ...x, exercises: x.exercises.map((e) => ({ ...e, exerciseId: remap.get(e.exerciseId) ?? e.exerciseId })) }
            : x

        // Ordner: höchstens einer bleibt aktiv; Routinen mit unbekanntem Ordner kommen in «Ohne Ordner».
        let hasActive = s.folders.some((f) => f.active)
        const folders = fresh(s.folders, data.folders).map((f) => {
          const active = !!f.active && !hasActive
          if (active) hasActive = true
          return { ...f, active }
        })
        const folderIds = new Set([...s.folders, ...folders].map((f) => f.id))
        const templates = fresh(s.templates, data.templates)
          .map(fix)
          .map((t) => (t.folderId && !folderIds.has(t.folderId) ? { ...t, folderId: null } : t))
        // Trainings ohne Routine werden einer Routine mit gleichem Namen zugeordnet.
        const tplByName = new Map([...s.templates, ...templates].map((t) => [key(t.name), t.id]))
        const workouts = fresh(s.workouts, data.workouts).map((w) => {
          const fixed = fix(w)
          return fixed.templateId ? fixed : { ...fixed, templateId: tplByName.get(key(fixed.name)) ?? null }
        })
        // Ziele: höchstens eines bleibt offen (das zuletzt begonnene); frühere offene enden, wo das nächste beginnt.
        const mergedGoals = [...s.goals, ...fresh(s.goals, data.goals)].sort((a, b) => a.startedAt - b.startedAt)
        const goals = mergedGoals.map((g, i) =>
          g.endedAt == null && i < mergedGoals.length - 1 ? { ...g, endedAt: mergedGoals[i + 1].startedAt } : g,
        )
        set({
          templates: [...s.templates, ...templates],
          folders: [...s.folders, ...folders],
          goals,
          workouts: [...s.workouts, ...workouts].sort((a, b) => b.startedAt - a.startedAt),
          customExercises: [...s.customExercises, ...newCustom],
          // Einstellungen zusammengeführter Übungen gehören zur vorhandenen Übung; deren eigene haben Vorrang.
          exercisePrefs: {
            ...Object.fromEntries(Object.entries(data.exercisePrefs).map(([id, p]) => [remap.get(id) ?? id, p])),
            ...s.exercisePrefs,
          },
        })
        return { templates: templates.length, workouts: workouts.length }
      },

      startRest: (setId, seconds) =>
        set({ rest: { setId, endsAt: Date.now() + seconds * 1000, duration: seconds } }),

      adjustRest: (delta) =>
        set((s) => {
          if (!s.rest) return {}
          const endsAt = s.rest.endsAt + delta * 1000
          if (endsAt <= Date.now()) return { rest: null }
          return { rest: { ...s.rest, endsAt, duration: Math.max(1, s.rest.duration + delta) } }
        }),

      stopRest: () => set({ rest: null }),
    }),
    {
      name: 'trainingsapp',
      version: 8,
      migrate: (persisted, version) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const s = persisted as any
        if (version < 2) {
          // v1 → v2: Übungs-IDs auf die neue Datenbank umstellen, eigene Übungen erweitern.
          const fix = (w: { exercises: ExerciseEntry[] }) => ({
            ...w,
            exercises: w.exercises.map((e) => ({ ...e, exerciseId: LEGACY_IDS[e.exerciseId] ?? e.exerciseId })),
          })
          s.templates = (s.templates ?? []).map(fix)
          s.workouts = (s.workouts ?? []).map(fix)
          s.active = s.active ? fix(s.active) : null
          s.customExercises = (s.customExercises ?? []).map((e: Exercise) =>
            customExercise(e.id, { name: e.name, muscle: e.muscle, equipment: null, description: '', photoId: null }),
          )
        }
        if (version < 3) {
          // v2 → v3: wörtliche "\n" in Notizen bereinigen, Strong-Notizen in Ort/Rückmeldung zerlegen.
          s.workouts = (s.workouts ?? []).map(cleanWorkoutText)
        }
        if (version < 4) {
          // v3 → v4: Einheit pro Training; die Strong-Trainings der USA-Reise sind in Pfund.
          s.workouts = (s.workouts ?? []).map(cleanWorkoutText)
        }
        if (version < 5) {
          // v4 → v5: «Beine» ist in Quadrizeps, Beinbeuger, Gesäss, Waden und Hüfte aufgeteilt.
          s.customExercises = (s.customExercises ?? []).map((e: Exercise) => ({
            ...e,
            muscle: splitLegGroup(e.muscle, e.name),
          }))
        }
        if (version < 6) {
          // v5 → v6: Routinenordner. Vorhandene Routinen kommen in einen aktiven Ordner.
          const tpls: Template[] = s.templates ?? []
          s.folders = s.folders ?? []
          if (tpls.length && !s.folders.length) {
            const names = tpls.map((t) => t.name.toLowerCase())
            const ppl = ['push', 'pull', 'leg'].every((k) => names.some((n) => n.includes(k)))
            const f: Folder = { id: uid(), name: ppl ? 'Push Pull Leg' : 'Meine Routinen', active: true, createdAt: Date.now() }
            s.folders = [f]
            s.templates = tpls.map((t) => ({ ...t, folderId: f.id }))
          }
        }
        if (version < 7) {
          // v6 → v7: Trainingsziele (anfangs keine).
          s.goals = s.goals ?? []
        }
        if (version < 8) {
          // v7 → v8: «Rücken» und «Schultern» sind in Latissimus, Oberer Rücken, Trapez, Unterer Rücken
          // sowie vordere, seitliche und hintere Schulter aufgeteilt.
          s.customExercises = (s.customExercises ?? []).map((e: Exercise) => ({
            ...e,
            muscle: splitOldGroup(e.muscle, e.name),
          }))
        }
        return s as State
      },
    },
  ),
)

/** Bereits verwendete Orte (neueste zuerst) als Vorschläge für das Ortsfeld. */
export function useKnownLocations() {
  const workouts = useStore((s) => s.workouts)
  const templates = useStore((s) => s.templates)
  return useMemo(() => {
    const seen = new Set<string>()
    for (const x of [...workouts, ...templates]) {
      const l = x.location?.trim()
      if (l) seen.add(l)
    }
    return [...seen]
  }, [workouts, templates])
}

export function useExerciseMap() {
  const custom = useStore((s) => s.customExercises)
  return useMemo(() => new Map([...EXERCISES, ...custom].map((e) => [e.id, e])), [custom])
}

/**
 * Übungen für Liste und Auswahl: eigene zuerst, dann die Datenbank ohne ausgeblendete Übungen
 * (siehe `isHidden`); was schon in Trainings oder Routinen vorkommt, bleibt sichtbar.
 */
export function useLibrary() {
  const custom = useStore((s) => s.customExercises)
  const workouts = useStore((s) => s.workouts)
  const templates = useStore((s) => s.templates)
  const active = useStore((s) => s.active)
  return useMemo(() => {
    const used = new Set<string>()
    for (const w of [...workouts, ...templates, ...(active ? [active] : [])])
      for (const e of w.exercises) used.add(e.exerciseId)
    return [...custom, ...EXERCISES.filter((e) => !isHidden(e) || used.has(e.id))]
  }, [custom, workouts, templates, active])
}

/** Liefert die Sets der zuletzt gespeicherten Ausführung einer Übung. */
export function usePrevious() {
  const workouts = useStore((s) => s.workouts)
  return useCallback(
    (exerciseId: string): SetEntry[] | null => {
      for (const w of workouts) {
        const e = w.exercises.find((x) => x.exerciseId === exerciseId)
        // Ausreisser dienen nicht als Vorgabe; Trainings, die nur daraus bestehen, werden übersprungen.
        const sets = e?.sets.filter((s) => !s.outlier)
        if (sets?.length) return sets
      }
      return null
    },
    [workouts],
  )
}
