import { useNavigate } from 'react-router-dom'
import { ask } from './dialogs'
import { useStore } from './store'

/** Startet ein Training (mit Routine oder leer); fragt nach, wenn schon eines läuft. */
export function useStartWorkout() {
  const active = useStore((s) => s.active)
  const startWorkout = useStore((s) => s.startWorkout)
  const nav = useNavigate()
  return async (templateId: string | null) => {
    if (
      active &&
      !(await ask('Es läuft bereits ein Training. Verwerfen und neues starten?', {
        confirmLabel: 'Verwerfen und starten',
        danger: true,
      }))
    )
      return
    startWorkout(templateId)
    nav('/training')
  }
}
