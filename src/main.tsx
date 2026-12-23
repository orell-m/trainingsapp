import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary'
import { useStore } from './store'
import { applyTheme } from './theme'
import { installViewportFix } from './viewportFix'

applyTheme(useStore.getState().settings.theme)
useStore.subscribe((s, prev) => {
  if (s.settings.theme !== prev.settings.theme) applyTheme(s.settings.theme)
})

installViewportFix()

// Bittet den Browser, die lokalen Daten nicht automatisch zu löschen (wichtig v. a. auf iOS).
void navigator.storage?.persist?.()

// Frühere Übungsfotos (bis Dezember 2026) aus dem Offline-Speicher entfernen.
if ('caches' in window) void caches.delete('exercise-images').catch(() => {})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
