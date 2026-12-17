import { t } from './i18n'
import { useCallback, useMemo } from 'react'
import { create } from 'zustand'
import { createJSONStorage, persist, type PersistStorage } from 'zustand/middleware'
import { ask, notice } from './dialogs'
import { buildExerciseMap, EXERCISES, LEGACY_IDS, splitLegGroup, splitOldGroup } from './data/exercises'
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
import { MERGED_IDS, migrateMergedEntry } from './data/variants'
import { DEFAULT_SETTINGS, parseSettings, type Settings } from './settings'
import { doneOnly, download, localDateStamp, uid } from './utils'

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
  /** App-weite Einstellungen (Einstellungsseite). */
  settings: Settings
  /** Zeitpunkt des letzten Exports (null: noch nie). */
  lastBackupAt: number | null
  /** Zeitpunkt, an dem die Sicherungs-Erinnerung zuletzt auf später verschoben wurde. */
  backupSnoozedAt: number | null

  markBackup: () => void
  snoozeBackupReminder: () => void

  setProfileName: (name: string) => void
  setSettings: (patch: Partial<Settings>) => void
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
  importData: (data: Omit<BackupData, 'app' | 'version' | 'exportedAt'>) => {
    templates: number
    workouts: number
  }
  startRest: (setId: string, seconds: number) => void
  adjustRest: (deltaSeconds: number) => void
  stopRest: () => void
}

/**
 * Tiefe Kopie mit neuen IDs; done wird zurückgesetzt. Die Ausreisser-Markierung gilt nur für den
 * einen Satz eines Trainings und wird weder in die Routine noch ins nächste Training übernommen.
 */
export const cloneExercises = (exercises: ExerciseEntry[]): ExerciseEntry[] =>
  exercises.map((e) => ({
    ...e,
    id: uid(),
    sets: e.sets.map(({ outlier: _outlier, ...s }) => ({ ...s, id: uid(), done: false })),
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
      e.grip ?? null,
      e.sets.map((s) => [s.type, s.weight, s.reps, s.seconds ?? null]),
    ]),
  )

export const templateDiffers = (t: Template, w: Workout) => signature(t.exercises) !== signature(w.exercises)

/** Was von einem Training gespeichert wird: getrimmte Texte, nur abgehakte Sets, keine leeren Übungen. */
const cleanWorkout = (w: Workout): Workout => ({
  ...w,
  note: w.note?.trim() || undefined,
  location: w.location?.trim() || undefined,
  review: w.review ? { ...w.review, note: w.review.note?.trim() || null } : undefined,
  exercises: doneOnly(w.exercises).filter((e) => e.sets.length > 0),
})

const STORE_KEY = 'trainingsapp'

/** Gesetzt, wenn die gespeicherten Daten beim Start nicht gelesen werden konnten: Dann wird nichts überschrieben. */
let loadFailed = false
/** Der Hinweis «Speichern fehlgeschlagen» erscheint nur einmal pro Sitzung. */
let saveWarned = false

/**
 * localStorage mit Schutz vor Datenverlust: Ist der Speicher voll, wirft setItem. Ohne Abfangen bräche die
 * Aktion mittendrin ab und niemand merkte, dass nichts mehr gespeichert wird. Konnte der Start die Daten
 * nicht lesen, wird der Schlüssel nicht mehr beschrieben, sonst würde der leere Zustand die Daten ersetzen.
 */
const safeStorage = createJSONStorage<unknown>(() => ({
  getItem: (name) => localStorage.getItem(name),
  removeItem: (name) => localStorage.removeItem(name),
  setItem: (name, value) => {
    if (loadFailed) return
    try {
      localStorage.setItem(name, value)
    } catch (e) {
      console.error(e)
      if (saveWarned) return
      saveWarned = true
      void notice(
        t('Speichern fehlgeschlagen: Der Speicher des Browsers ist voll. Neue Eingaben gehen beim Schliessen verloren. Exportiere deine Daten in den Einstellungen.'),
      )
    }
  },
}))

/**
 * Konnten die Daten beim Start nicht gelesen werden (kaputter Eintrag, Fehler in der Migration), bleibt der
 * gespeicherte Text unangetastet und wird zusätzlich als Datei angeboten.
 */
function onLoadError(error: unknown) {
  console.error(error)
  loadFailed = true
  const raw = localStorage.getItem(STORE_KEY)
  if (!raw) return
  void ask(
    t('Deine gespeicherten Daten konnten nicht geladen werden. Sie bleiben unverändert erhalten; bis zur Klärung wird nichts gespeichert. Rohdaten jetzt als Datei sichern?'),
    { confirmLabel: t('Sichern') },
  ).then((ok) => ok && download(raw, 'application/json', `trainingsapp-rohdaten-${localDateStamp()}.json`))
}

/**
 * Fügt die gespeicherten Daten in den Anfangszustand ein. Einstellungen werden dabei immer geprüft, damit
 * später hinzugekommene Felder einen Standardwert haben. Ausreisser-Markierungen gehören nicht in Routinen
 * (frühere Versionen haben sie beim Aktualisieren einer Routine mitkopiert).
 */
function mergeStored(persisted: unknown, current: State): State {
  const p = (persisted ?? {}) as Partial<State>
  return {
    ...current,
    ...p,
    settings: parseSettings(p.settings),
    templates: (p.templates ?? current.templates).map((tpl) =>
      tpl.exercises.some((e) => e.sets.some((s) => s.outlier))
        ? { ...tpl, exercises: tpl.exercises.map((e) => ({ ...e, sets: e.sets.map(({ outlier: _o, ...s }) => s) })) }
        : tpl,
    ),
  }
}

/** Ersetzt den Eintrag mit gleicher ID oder hängt ihn an. */
const upsert = <T extends { id: string }>(xs: T[], x: T) =>
  xs.some((y) => y.id === x.id) ? xs.map((y) => (y.id === x.id ? x : y)) : [...xs, x]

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
      settings: DEFAULT_SETTINGS,
      lastBackupAt: null,
      backupSnoozedAt: null,

      markBackup: () => set({ lastBackupAt: Date.now() }),
      snoozeBackupReminder: () => set({ backupSnoozedAt: Date.now() }),

      setProfileName: (profileName) => set({ profileName }),

      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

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
          templates: upsert(s.templates, t),
        })),

      deleteTemplate: (id) => set((s) => ({ templates: s.templates.filter((t) => t.id !== id) })),

      saveFolder: (f) =>
        set((s) => ({
          folders: upsert(s.folders, f),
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
        const copy: Folder = { id: uid(), name: `${src.name} (${t('Kopie')})`, createdAt: Date.now(), ...(src.perWeek ? { perWeek: src.perWeek } : {}) }
        const now = Date.now()
        const idMap = new Map<string, string>()
        const templates = s.templates
          .filter((t) => t.folderId === id)
          .map((t) => {
            const newId = uid()
            idMap.set(t.id, newId)
            return { ...t, id: newId, folderId: copy.id, exercises: cloneExercises(t.exercises), createdAt: now, updatedAt: now }
          })
        if (src.schedule) copy.schedule = src.schedule.map((tid) => (tid != null ? (idMap.get(tid) ?? null) : null))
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
        const finished = cleanWorkout({ ...w, finishedAt: Date.now(), review: review ?? undefined })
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
                        note: finished.note,
                        location: finished.location,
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
          const cleaned = cleanWorkout(w)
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
        // Name und Einstellungen aus der Sicherung gelten nur beim Wiederherstellen in eine leere App.
        const empty = !s.workouts.length && !s.templates.length
        set({
          settings: empty && data.settings ? data.settings : s.settings,
          profileName: s.profileName || (data.profileName ?? ''),
          templates: [...s.templates, ...templates],
          folders: [...s.folders, ...folders],
          goals,
          workouts: [...s.workouts, ...workouts].sort((a, b) => b.startedAt - a.startedAt),
          customExercises: [...s.customExercises, ...newCustom],
          // Einstellungen zusammengeführter Übungen gehören zur vorhandenen Übung; deren eigene haben Vorrang.
          exercisePrefs: {
            ...Object.fromEntries(Object.entries(data.exercisePrefs).map(([id, p]) => [remap.get(id) ?? MERGED_IDS[id]?.id ?? id, p])),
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
      name: STORE_KEY,
      version: 11,
      storage: safeStorage as PersistStorage<State>,
      merge: mergeStored,
      onRehydrateStorage: () => (_state, error) => {
        if (error) onLoadError(error)
      },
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
        if (version < 9) {
          // v8 → v9: Einstellungen (Farbschema, Sprache, Einheiten, Aufwärmen, Ton).
          s.settings = parseSettings(s.settings)
        }
        if (version < 11) {
          // v9 → v10: Varianten, die sich nur im Griff unterscheiden, sind zu einer Übung mit Griff zusammengeführt.
          // v10 → v11: dazu Klimmzüge und Rudern. Der Schritt ist wiederholbar und nimmt alle MERGED_IDS.
          const fix = (w: { exercises: ExerciseEntry[] }) => ({ ...w, exercises: w.exercises.map(migrateMergedEntry) })
          s.templates = (s.templates ?? []).map(fix)
          s.workouts = (s.workouts ?? []).map(fix)
          s.active = s.active ? fix(s.active) : null
          // Einstellungen (Haftnotiz, Einheit, Stange) gehen an die zusammengeführte Übung, falls diese keine hat.
          const prefs = { ...(s.exercisePrefs ?? {}) }
          for (const [old, m] of Object.entries(MERGED_IDS)) {
            if (prefs[old] && !prefs[m.id]) prefs[m.id] = prefs[old]
            delete prefs[old]
          }
          s.exercisePrefs = prefs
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
  return buildExerciseMap(custom)
}

/** Übungen für Liste und Auswahl: eigene zuerst, dann die Datenbank. Ausgeblendete nur, wenn schon verwendet. */
export function useLibrary() {
  const custom = useStore((s) => s.customExercises)
  const templates = useStore((s) => s.templates)
  const workouts = useStore((s) => s.workouts)
  const active = useStore((s) => s.active)
  return useMemo(() => {
    const used = new Set(
      [...templates, ...workouts, ...(active ? [active] : [])].flatMap((x) => x.exercises.map((e) => e.exerciseId)),
    )
    return [...custom, ...EXERCISES.filter((e) => !e.hidden || used.has(e.id))]
  }, [custom, templates, workouts, active])
}

/**
 * Liefert die Sets der zuletzt gespeicherten Ausführung einer Übung. Mit Griff zuerst die letzte
 * Ausführung mit demselben Griff (die Gewichte unterscheiden sich je nach Griff), sonst irgendeine.
 */
export function usePrevious() {
  const workouts = useStore((s) => s.workouts)
  const latest = useMemo(() => {
    const map = new Map<string, SetEntry[]>()
    for (const w of workouts) {
      // Wie bisher zählt pro Training nur der erste Eintrag einer Übung (bzw. einer Übung mit Griff).
      const seen = new Set<string>()
      for (const e of w.exercises) {
        // Ausreisser dienen nicht als Vorgabe; Trainings, die nur daraus bestehen, werden übersprungen.
        const sets = e.sets.filter((s) => !s.outlier)
        for (const key of e.grip ? [e.exerciseId, `${e.exerciseId}|${e.grip}`] : [e.exerciseId]) {
          if (seen.has(key)) continue
          seen.add(key)
          if (!map.has(key) && sets.length) map.set(key, sets)
        }
      }
    }
    return map
  }, [workouts])
  return useCallback(
    (exerciseId: string, grip?: string): SetEntry[] | null =>
      (grip ? latest.get(`${exerciseId}|${grip}`) : undefined) ?? latest.get(exerciseId) ?? null,
    [latest],
  )
}
