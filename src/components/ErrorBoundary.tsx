import { Component, type ErrorInfo, type ReactNode } from 'react'
import { buildBackup, downloadBackup } from '../backup'
import { useStore } from '../store'

interface State {
  error: Error | null
}

/**
 * Fängt Fehler beim Anzeigen ab. Statt einer weissen Seite erscheint ein Hinweis, und die Daten
 * lassen sich trotzdem noch exportieren.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack)
  }

  private exportData = () => {
    try {
      downloadBackup(buildBackup(useStore.getState()))
    } catch (e) {
      console.error(e)
    }
  }

  private goHome = () => {
    window.location.hash = '#/'
    this.setState({ error: null })
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className="page error-page">
        <h1>Etwas ist schiefgelaufen</h1>
        <p className="muted">
          Diese Ansicht konnte nicht angezeigt werden. Deine Daten sind weiterhin gespeichert. Exportiere sie zur
          Sicherheit, bevor du weitermachst.
        </p>
        <button className="btn-primary wide" onClick={this.exportData}>
          Daten exportieren
        </button>
        <button className="btn-secondary wide" onClick={this.goHome}>
          Zur Startseite
        </button>
        <button className="btn-secondary wide" onClick={() => window.location.reload()}>
          Neu laden
        </button>
        <pre className="error-detail">{error.message}</pre>
      </div>
    )
  }
}
