import { fmtDuration, useNow } from '../utils'

/** Laufende Trainingsdauer. Tickt für sich, damit nicht die ganze Seite jede Sekunde neu rendert. */
export function Elapsed({ since }: { since: number }) {
  const now = useNow(1000)
  return <>{fmtDuration((now - since) / 1000)}</>
}
