import type { Theme } from './settings'

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')
let theme: Theme = 'system'

function update() {
  const dark = theme === 'dark' || (theme === 'system' && darkQuery.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#ffffff')
}

/** Setzt das Farbschema; bei «system» folgt es weiter der Geräteeinstellung. */
export function applyTheme(next: Theme) {
  theme = next
  update()
}

darkQuery.addEventListener('change', update)
