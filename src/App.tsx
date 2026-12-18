import { t } from './i18n'
import { useEffect, useRef } from 'react'
import {
  Navigate,
  NavLink,
  Outlet,
  RouterProvider,
  ScrollRestoration,
  createHashRouter,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { DialogHost } from './components/DialogHost'
import { RouteError } from './components/ErrorBoundary'
import { Icon } from './components/Icon'
import { RestWatcher } from './components/Rest'
import { ActiveWorkout } from './pages/ActiveWorkout'
import { WeeklyReviewWatcher } from './coach/WeeklyReviewWatcher'
import { useCoach } from './coach/store'
import { Coach } from './pages/Coach'
import { Exercises } from './pages/Exercises'
import { History } from './pages/History'
import { FolderPage } from './pages/FolderPage'
import { Home } from './pages/Home'
import { Profile } from './pages/Profile'
import { RoutineEditor } from './pages/RoutineEditor'
import { SettingsPage } from './pages/Settings'
import { WorkoutEditor } from './pages/WorkoutEditor'
import { useStore } from './store'
import { Elapsed } from './components/Elapsed'

function ActiveBanner() {
  const active = useStore((s) => s.active)
  const nav = useNavigate()
  if (!active) return null
  return (
    <button className="active-banner" onClick={() => nav('/training')}>
      <span>
        <strong>{active.name}</strong> {t('läuft')} · <Elapsed since={active.startedAt} />
      </span>
      <span>{t('Fortsetzen ›')}</span>
    </button>
  )
}

function TabLayout() {
  // Ordner-Seiten gehören zum Tab «Training».
  const { pathname } = useLocation()
  const inFolder = pathname.startsWith('/ordner')
  const dock = useRef<HTMLDivElement>(null)
  const coachUnread = useCoach((s) => s.unread)

  // Höhe von Tab-Leiste und Banner als CSS-Variable, damit das Eingabefeld des Coachs darüber sitzt.
  useEffect(() => {
    const el = dock.current
    if (!el) return
    const set = () => document.documentElement.style.setProperty('--dock-h', `${el.offsetHeight}px`)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <>
      <main className={`with-tabbar${pathname === '/coach' ? ' no-pad' : ''}`}>
        <Outlet />
      </main>
      <div className="bottom-dock" ref={dock}>
        <ActiveBanner />
        <nav className="tabbar">
          <NavLink to="/profil">
            {({ isActive }) => (
              <>
                <Icon name="user" size={24} filled={isActive} />
                {t('Profil')}
              </>
            )}
          </NavLink>
          <NavLink to="/verlauf">
            {({ isActive }) => (
              <>
                <Icon name="history" size={24} filled={isActive} />
                {t('Verlauf')}
              </>
            )}
          </NavLink>
          <NavLink to="/" end className={({ isActive }) => (isActive || inFolder ? 'active' : '')}>
            {({ isActive }) => (
              <>
                <Icon name="dumbbell" size={24} filled={isActive || inFolder} />
                {t('Training')}
              </>
            )}
          </NavLink>
          <NavLink to="/coach">
            {({ isActive }) => (
              <>
                <span className="tab-icon">
                  <Icon name="chat" size={24} filled={isActive} />
                  {coachUnread && <span className="tab-dot" role="img" aria-label={t('Neue Mitteilung vom Coach')} />}
                </span>
                {t('Coach')}
              </>
            )}
          </NavLink>
          <NavLink to="/uebungen">
            {({ isActive }) => (
              <>
                <Icon name="book" size={24} filled={isActive} />
                {t('Übungen')}
              </>
            )}
          </NavLink>
        </nav>
      </div>
    </>
  )
}

/** Gemeinsamer Rahmen aller Seiten: Pausen-Ton und Dialoge laufen überall mit. */
function Root() {
  return (
    <>
      <RestWatcher />
      <WeeklyReviewWatcher />
      <DialogHost />
      <Outlet />
      {/* Neue Seite: nach oben scrollen; Zurück-Taste: alte Position wiederherstellen. */}
      <ScrollRestoration />
    </>
  )
}

// Daten-Router (statt <HashRouter>), damit Editoren das Verlassen mit ungespeicherten
// Änderungen per useBlocker abfangen können, auch über die Zurück-Taste.
const router = createHashRouter([
  {
    element: <Root />,
    errorElement: <RouteError />,
    children: [
      {
        element: <TabLayout />,
        children: [
          { path: '/', element: <Home /> },
          { path: '/ordner/:id', element: <FolderPage /> },
          { path: '/verlauf', element: <History /> },
          { path: '/uebungen', element: <Exercises /> },
          { path: '/profil', element: <Profile /> },
          { path: '/coach', element: <Coach /> },
        ],
      },
      { path: '/einstellungen', element: <SettingsPage /> },
      { path: '/routine/neu', element: <RoutineEditor key="neu" /> },
      { path: '/routine/:id', element: <RoutineEditor /> },
      { path: '/training', element: <ActiveWorkout /> },
      { path: '/verlauf/:id', element: <WorkoutEditor /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
