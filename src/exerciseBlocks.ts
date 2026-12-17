import type { ExerciseEntry } from './types'

/** Teilt in Blöcke: zusammenhängende Übungen derselben Gruppe bilden einen Block, sonst eine Einzelübung. */
export function toBlocks(list: ExerciseEntry[]): ExerciseEntry[][] {
  const blocks: ExerciseEntry[][] = []
  for (const e of list) {
    const last = blocks.at(-1)
    if (last && e.supersetId && last[0].supersetId === e.supersetId) last.push(e)
    else blocks.push([e])
  }
  return blocks
}
