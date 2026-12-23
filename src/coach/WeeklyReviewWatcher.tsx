import { useEffect } from 'react'
import { useStore } from '../store'
import { CHECK_MS, checkWeeklyReview } from './weekly'

/** Unsichtbar: prüft beim Start, beim Zurückkehren in die App, wenn das Netz wieder da ist und jede Minute, ob der Wochenrückblick fällig ist. */
export function WeeklyReviewWatcher() {
  const enabled = useStore((s) => s.settings.weeklyReview)
  useEffect(() => {
    if (!enabled) return
    void checkWeeklyReview()
    const onVisible = () => {
      if (document.visibilityState === 'visible') void checkWeeklyReview()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onVisible)
    const id = setInterval(onVisible, CHECK_MS)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onVisible)
      clearInterval(id)
    }
  }, [enabled])
  return null
}
