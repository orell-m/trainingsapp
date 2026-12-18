/**
 * iOS Safari: Nach dem Öffnen und Schliessen der Tastatur (z. B. Suche in der Übungsliste) stimmt die
 * Lage fester Elemente oft nicht mehr mit dem sichtbaren Bereich überein; ein Vollbild-Fenster (.modal)
 * hing dann mit seiner Kopfzeile mitten im Bild. Darum werden Lage und Höhe des sichtbaren Bereichs
 * (visualViewport) laufend als CSS-Variablen gesetzt, und .modal richtet sich danach.
 */
export function installViewportFix() {
  const vv = window.visualViewport
  if (!vv) return
  const root = document.documentElement
  const update = () => {
    root.style.setProperty('--vv-top', `${vv.offsetTop}px`)
    root.style.setProperty('--vv-height', `${vv.height}px`)
  }
  update()
  vv.addEventListener('resize', update)
  vv.addEventListener('scroll', update)
  // Tastatur zu: iOS die Lage neu berechnen lassen, sobald die Animation vorbei ist.
  document.addEventListener('focusout', () => {
    window.setTimeout(() => {
      const el = document.activeElement
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return
      window.scrollTo(window.scrollX, window.scrollY)
      update()
    }, 300)
  })
}
