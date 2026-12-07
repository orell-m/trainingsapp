/** Runder Abstand (1, 2, 5 × 10^n) für etwa n Achsenwerte. */
export function niceStep(range: number, n: number) {
  const raw = range / n
  const pow = 10 ** Math.floor(Math.log10(raw))
  const f = raw / pow
  return (f <= 1.5 ? 1 : f <= 3 ? 2 : f <= 7 ? 5 : 10) * pow
}
