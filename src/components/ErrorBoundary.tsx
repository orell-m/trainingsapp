import { t } from '../i18n'
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { useNavigate, useRouteError } from 'react-router-dom'
import { exportAll } from '../backup'

const exportData = () => {
  try {
    exportAll()
  } catch (e) {
    console.error(e)
  }
}

/** Hinweis statt weisser Seite; die Daten lassen sich trotzdem noch exportieren. */
function ErrorScreen({ message, onHome }: { message: string; onHome: () => void }) {
  return (
    <div className="page error-page">
      <h1>{t('Etwas ist schiefgelaufen')}</h1>
      <p className="muted">
        {t('Diese Ansicht konnte nicht angezeigt werden. Deine Daten sind weiterhin gespeichert. Exportiere sie zur Sicherheit, bevor du weitermachst.')}
      </p>
      <button className="btn-primary wide" onClick={exportData}>
        {t('Daten exportieren')}
      </button>
      <button className="btn-secondary wide" onClick={onHome}>
        {t('Zur Startseite')}
      </button>
      <button className="btn-secondary wide" onClick={() => window.location.reload()}>
        {t('Neu laden')}
      </button>
      <pre className="error-detail">{message}</pre>
    </div>
  )
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** Fehleransicht für Fehler innerhalb der Seiten (errorElement des Routers). */
export function RouteError() {
  const error = useRouteError()
  const nav = useNavigate()
  console.error(error)
  return <ErrorScreen message={messageOf(error)} onHome={() => nav('/')} />
}

/** Äusserste Fehlergrenze für alles, was ausserhalb des Routers schiefgeht. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <ErrorScreen
        message={messageOf(error)}
        onHome={() => {
          window.location.hash = '#/'
          this.setState({ error: null })
        }}
      />
    )
  }
}
