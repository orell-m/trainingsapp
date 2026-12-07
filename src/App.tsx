import { HashRouter, Navigate, NavLink, Outlet, Route, Routes, useNavigate } from 'react-router-dom'
import { DialogHost } from './components/DialogHost'
import { RestWatcher } from './components/Rest'
import { ActiveWorkout } from './pages/ActiveWorkout'
import { Exercises } from './pages/Exercises'
import { History } from './pages/History'
import { Home } from './pages/Home'
import { Profile } from './pages/Profile'
import { RoutineEditor } from './pages/RoutineEditor'
import { WorkoutEditor } from './pages/WorkoutEditor'
import { useStore } from './store'
import { fmtDuration, useNow } from './utils'

function ActiveBanner() {
  const active = useStore((s) => s.active)
  const now = useNow(active ? 1000 : null)
  const nav = useNavigate()
  if (!active) return null
  return (
    <button className="active-banner" onClick={() => nav('/training')}>
      <span>
        <strong>{active.name}</strong> läuft · {fmtDuration((now - active.startedAt) / 1000)}
      </span>
      <span>Fortsetzen ›</span>
    </button>
  )
}

function TabLayout() {
  return (
    <>
      <main className="with-tabbar">
        <Outlet />
      </main>
      <div className="bottom-dock">
        <ActiveBanner />
        <nav className="tabbar">
          <NavLink to="/" end>
            <span className="tab-icon">🏋️</span>Training
          </NavLink>
          <NavLink to="/verlauf">
            <span className="tab-icon">🕘</span>Verlauf
          </NavLink>
          <NavLink to="/uebungen">
            <span className="tab-icon">📖</span>Übungen
          </NavLink>
          <NavLink to="/profil">
            <span className="tab-icon">👤</span>Profil
          </NavLink>
        </nav>
      </div>
    </>
  )
}

export default function App() {
  return (
    <HashRouter>
      <RestWatcher />
      <DialogHost />
      <Routes>
        <Route element={<TabLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/verlauf" element={<History />} />
          <Route path="/uebungen" element={<Exercises />} />
          <Route path="/profil" element={<Profile />} />
        </Route>
        <Route path="/routine/neu" element={<RoutineEditor key="neu" />} />
        <Route path="/routine/:id" element={<RoutineEditor />} />
        <Route path="/training" element={<ActiveWorkout />} />
        <Route path="/verlauf/:id" element={<WorkoutEditor />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  )
}
