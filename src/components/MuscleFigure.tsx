import { BODY_MAP } from '../data/bodyMap'
import { muscleGroupOf } from '../data/exercises'
import type { Exercise } from '../types'

type Side = keyof typeof BODY_MAP

/** Muskelgruppe → Muskeln der Körpergrafik und Ausschnitt [x, y, Breite] für das Listenbild. */
const GROUPS: Record<string, { side: Side; parts: string[]; crop: [number, number, number] }> = {
  Brust: { side: 'front', parts: ['chest'], crop: [142, 190, 440] },
  Latissimus: { side: 'back', parts: ['lats'], crop: [863, 270, 440] },
  'Oberer Rücken': { side: 'back', parts: ['scapula', 'trapezius'], crop: [863, 220, 440] },
  Trapez: { side: 'back', parts: ['trapezius'], crop: [863, 180, 440] },
  'Unterer Rücken': { side: 'back', parts: ['lower-back'], crop: [863, 340, 440] },
  'Vordere Schulter': { side: 'front', parts: ['deltoids'], crop: [142, 170, 440] },
  'Seitliche Schulter': { side: 'front', parts: ['deltoids'], crop: [142, 170, 440] },
  'Hintere Schulter': { side: 'back', parts: ['deltoids'], crop: [863, 170, 440] },
  Rotatorenmanschette: { side: 'back', parts: ['scapula'], crop: [863, 170, 440] },
  Bizeps: { side: 'front', parts: ['biceps'], crop: [132, 220, 460] },
  Trizeps: { side: 'back', parts: ['triceps'], crop: [853, 220, 460] },
  Unterarme: { side: 'front', parts: ['forearm'], crop: [82, 310, 560] },
  Quadrizeps: { side: 'front', parts: ['quadriceps'], crop: [122, 560, 480] },
  Beinbeuger: { side: 'back', parts: ['hamstring'], crop: [843, 630, 480] },
  Gesäss: { side: 'back', parts: ['gluteal'], crop: [863, 480, 440] },
  Waden: { side: 'back', parts: ['calves'], crop: [843, 900, 480] },
  Hüfte: { side: 'front', parts: ['adductors'], crop: [142, 560, 440] },
  Core: { side: 'front', parts: ['abs', 'obliques'], crop: [142, 350, 440] },
  Nacken: { side: 'back', parts: ['neck'], crop: [903, 90, 360] },
}

const groupsOf = (keys: readonly string[], ex: Exercise) =>
  keys.map((k) => GROUPS[muscleGroupOf(k, ex) ?? '']).filter((g) => !!g)

/** Körper einer Seite; Haupt- und stark beteiligte Muskeln eingefärbt wie die Muskel-Tags. */
function Body({ side, exercise }: { side: Side; exercise: Exercise }) {
  const parts = (keys: readonly string[]) =>
    new Set(groupsOf(keys, exercise).filter((g) => g.side === side).flatMap((g) => g.parts))
  const primary = parts(exercise.primary)
  const secondary = parts(exercise.secondary)
  return Object.entries(BODY_MAP[side]).map(([name, d]) => (
    <path key={name} d={d} className={primary.has(name) ? 'main' : secondary.has(name) ? 'helper' : undefined} />
  ))
}

/** Listenbild für Übungen ohne Zeichnung: Ausschnitt mit dem Hauptmuskel; null, wenn er unbekannt ist. */
export function MuscleThumb({ exercise }: { exercise: Exercise }) {
  const group = GROUPS[exercise.muscle]
  if (!group) return null
  const [x, y, size] = group.crop
  return (
    <span className="thumb muscle-figure">
      <svg viewBox={`${x} ${y} ${size} ${size}`} aria-hidden="true">
        <Body side={group.side} exercise={exercise} />
      </svg>
    </span>
  )
}

/** Vorder- und Rückansicht mit den beteiligten Muskeln, für die Detailansicht. */
export function MuscleFigure({ exercise }: { exercise: Exercise }) {
  return (
    <div className="detail-media muscle-figure">
      <svg viewBox="0 70 1448 1300" aria-hidden="true">
        <Body side="front" exercise={exercise} />
        <Body side="back" exercise={exercise} />
      </svg>
    </div>
  )
}
