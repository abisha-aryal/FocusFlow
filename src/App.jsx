import { useEffect, useRef, useState } from 'react'
import { activateAccount, read, useStored } from './lib/storage'
import { API, enablePush, fetchPreferences, fetchSession, logout, startSync, syncNow } from './lib/sync'
import { LEGACY_IMPORT_DECISION, mergeBackup, readLegacyBackup } from './lib/backup'
import { isAssignmentComplete } from './lib/date'
import { useReminders } from './hooks/useReminders'
import { useTimer } from './hooks/useTimer'
import Icon from './components/Icon'
import Dashboard from './pages/Dashboard'
import Focus from './pages/Focus'
import Assignments from './pages/Assignments'
import Activities from './pages/Activities'
import Study from './pages/Study'
import Calendar from './pages/Calendar'
import Learning from './pages/Learning'
import Todos from './pages/Todos'
import History from './pages/History'
import More from './pages/More'
import Auth from './pages/Auth'
import Settings from './pages/Settings'

const MOBILE_NAV = [
  ['Dashboard', 'Today', 'home'],
  ['Schedule', 'Plan', 'calendar'],
  ['Tasks', 'Tasks', 'tasks'],
  ['Focus', 'Focus', 'play'],
  ['More', 'More', 'gear'],
]
const MORE_PAGES = new Set([
  'Settings', 'Study', 'Assignments', 'Activities', 'History', 'Learning goals',
  'ReviewOverview', 'ReviewTime', 'ReviewTasks', 'ReviewSubjects', 'ReviewInsights',
])

export default function App() {
  const [page, setPage] = useStored('view', 'Dashboard')
  const timer = useTimer() // lives here so it keeps running across pages
  const [assignments, setAssignments] = useStored('assignments', [])
  const [subjects, setSubjects] = useStored('subjects', [])
  const [topics, setTopics] = useStored('topics', [])
  const [events, setEvents] = useStored('events', [])
  const [goals, setGoals] = useStored('goals', [])
  const [todos, setTodos] = useStored('todos', [])
  const [sessions, setSessions] = useStored('sessions', [])
  const [habits, setHabits] = useStored('habits', [])
  const [user, setUser] = useStored('user', null)
  const [preferences, setPreferences] = useStored('preferences', { theme: 'light' })
  const [syncStatus, setSyncStatus] = useStored('syncStatus', '')
  const [authState, setAuthState] = useState(user ? 'authenticated' : API ? 'checking' : 'unauthenticated')
  const [legacyImport, setLegacyImport] = useState(null)
  const logoutRequested = useRef(false)
  const [week, setWeek] = useState(0)
  const [day, setDay] = useState(null)
  const [alerts, dismiss] = useReminders()
  useEffect(() => startSync(), [])
  useEffect(() => {
    let active = true
    let checking = false
    if (!API) {
      setAuthState(user ? 'authenticated' : 'unauthenticated')
      return () => { active = false }
    }

    const checkSession = async () => {
      if (checking || logoutRequested.current) return
      checking = true
      try {
        const sessionUser = await fetchSession()
        if (!active) return
        if (sessionUser) activateAccount(sessionUser.id)
        setUser(sessionUser)
        setAuthState(sessionUser ? 'authenticated' : 'unauthenticated')
        if (!sessionUser) setSyncStatus('Please log in again')
      } catch {
        if (!active) return
        setSyncStatus('Offline, will sync later')
        setAuthState(user ? 'authenticated' : 'unauthenticated')
      } finally {
        checking = false
      }
    }

    const retry = () => { void checkSession() }
    retry()
    const interval = setInterval(retry, 30000)
    window.addEventListener('online', retry)
    return () => {
      active = false
      clearInterval(interval)
      window.removeEventListener('online', retry)
    }
  }, [])
  useEffect(() => {
    if (authState === 'authenticated' && !user) setAuthState('unauthenticated')
  }, [authState, user])
  useEffect(() => {
    if (!user || !API) return
    let active = true
    let fetching = false
    const refreshPreferences = async () => {
      if (fetching) return
      fetching = true
      try {
        const data = await fetchPreferences()
        if (!active || read('user', null)?.id !== user.id) return
        setUser(data.user)
        setPreferences(data.settings)
      } catch {
        if (active) setSyncStatus('Offline, will sync later')
      } finally {
        fetching = false
      }
    }
    const wake = () => {
      if (document.visibilityState === 'visible') void refreshPreferences()
    }
    void refreshPreferences()
    const interval = setInterval(wake, 20000)
    window.addEventListener('focus', wake)
    window.addEventListener('online', wake)
    document.addEventListener('visibilitychange', wake)
    return () => {
      active = false
      clearInterval(interval)
      window.removeEventListener('focus', wake)
      window.removeEventListener('online', wake)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [user?.id])
  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme || 'light'
  }, [preferences.theme])
  useEffect(() => { if (user) enablePush() }, [user?.id, preferences.timezone])
  // re-render each minute so "today" changes after midnight
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 60000)
    return () => clearInterval(id)
  }, [])

  const go = (next) => {
    setDay(null)
    setPage(next)
    window.scrollTo(0, 0)
  }
  const openDay = (d) => {
    go('Schedule')
    setDay(d)
  }
  const onLoggedIn = (account) => {
    logoutRequested.current = false
    try {
      const backup = readLegacyBackup(window.localStorage)
      if (backup) setLegacyImport({ accountId: account.id, backup })
    } catch (error) {
      setSyncStatus(error.message)
    }
    activateAccount(account.id)
    setUser(account)
    setAuthState('authenticated')
  }
  const finishLegacyImport = (accept) => {
    if (!legacyImport) return
    if (window.localStorage.getItem(LEGACY_IMPORT_DECISION)) {
      setLegacyImport(null)
      return
    }
    if (!accept) {
      window.localStorage.setItem(LEGACY_IMPORT_DECISION, `declined:${legacyImport.accountId}`)
      setLegacyImport(null)
      return
    }
    try {
      const current = { assignments, subjects, topics, events, goals, todos, sessions, habits }
      const result = mergeBackup(current, legacyImport.backup)
      setAssignments(result.collections.assignments)
      setSubjects(result.collections.subjects)
      setTopics(result.collections.topics)
      setEvents(result.collections.events)
      setGoals(result.collections.goals)
      setTodos(result.collections.todos)
      setSessions(result.collections.sessions)
      setHabits(result.collections.habits)
      window.localStorage.setItem(LEGACY_IMPORT_DECISION, `accepted:${legacyImport.accountId}`)
      setSyncStatus(`Imported ${result.added} saved records. Syncing...`)
      setLegacyImport(null)
      void syncNow()
    } catch (error) {
      setSyncStatus(`Import failed: ${error.message}`)
    }
  }
  const onLogout = async () => {
    logoutRequested.current = true
    setUser(null)
    setAuthState('unauthenticated')
    try {
      await logout()
    } catch (error) {
      setSyncStatus(`Logout failed: ${error.message}`)
    }
  }

  // starting an assignment puts it in today's tasks and links it to the timer
  const startAssignment = (a) => {
    const title = a.subject && a.title !== a.subject ? `${a.subject}: ${a.title}` : a.subject || a.title
    setAssignments((all) => all.map((i) => (i.id === a.id ? { ...i, status: 'In Progress' } : i)))
    if (!timer.started) {
      timer.setSubject(title)
      timer.start()
    }
    go('Focus')
  }

  const screens = {
    Dashboard: <Dashboard go={go} timer={timer} assignments={assignments} events={events} todos={todos}
      setAssignments={setAssignments} setTodos={setTodos} topics={topics} setTopics={setTopics}
      preferences={preferences} week={week} setWeek={setWeek} openDay={openDay} />,
    Focus: <Focus timer={timer} subjects={subjects} todos={todos} go={go} />,
    Tasks: <Todos items={todos} setItems={setTodos} />,
    Assignments: <Assignments items={assignments} setItems={setAssignments} subjects={subjects} onStart={startAssignment} />,
    Activities: <Activities items={events} setItems={setEvents} />,
    Schedule: <Calendar key={day} initialDay={day} items={events}
      tasks={todos} topics={topics} assignments={assignments} subjects={subjects} />,
    History: <History timer={timer} go={go} todos={todos} assignments={assignments} subjects={subjects} topics={topics} />,
    ReviewOverview: <History timer={timer} go={go} activeTab="Overview"
      todos={todos} assignments={assignments} subjects={subjects} topics={topics} />,
    ReviewTime: <History timer={timer} go={go} activeTab="Time"
      todos={todos} assignments={assignments} subjects={subjects} topics={topics} />,
    ReviewInsights: <History timer={timer} go={go} activeTab="Insights"
      todos={todos} assignments={assignments} subjects={subjects} topics={topics} />,
    ReviewTasks: <History timer={timer} go={go} activeTab="Tasks"
      todos={todos} assignments={assignments} subjects={subjects} topics={topics} />,
    ReviewSubjects: <History timer={timer} go={go} activeTab="Subjects"
      todos={todos} assignments={assignments} subjects={subjects} topics={topics} />,
    More: <More go={go} onLogout={onLogout} />,
    Settings: <Settings onLogout={onLogout} />,
    Study: <Study subjects={subjects} setSubjects={setSubjects} topics={topics} setTopics={setTopics} />,
    'Learning goals': <Learning items={goals} setItems={setGoals} />,
  }

  if (authState === 'checking') {
    return <main className="auth-page"><p role="status">Checking your session...</p></main>
  }
  if (authState !== 'authenticated' || !user) {
    return <Auth onLoggedIn={onLoggedIn} />
  }

  return (
    <div className="layout">
      <nav aria-label="Main navigation">
        <div className="mobile-nav">
          {MOBILE_NAV.map(([route, label, icon]) => {
            const active = route === page || (route === 'More' && MORE_PAGES.has(page))
            return (
              <button key={route} className={active ? 'active' : ''}
                aria-label={route} aria-current={active ? 'page' : undefined}
                onClick={() => go(route)}>
                <Icon name={icon} /><span>{label}</span>
              </button>
            )
          })}
        </div>
      </nav>
      <main>
        {syncStatus && <p className="card muted" role="status">{syncStatus}</p>}
        {legacyImport && (
          <section className="card" role="dialog" aria-modal="true" aria-labelledby="legacy-import-title">
            <h2 id="legacy-import-title">Move the data on this device into this account?</h2>
            <p>Your existing local records will be merged. Matching records in this account are kept unchanged. The old local data is not deleted.</p>
            <div className="row">
              <button className="primary" onClick={() => finishLegacyImport(true)}>Move data</button>
              <button onClick={() => finishLegacyImport(false)}>Not now</button>
            </div>
          </section>
        )}
        {alerts.map((a) => (
          <div className="card item alert" role="alert" key={a.key}>
            <b className="grow"><Icon name="bell" size={16} /> {a.text}</b>
            <button onClick={() => dismiss(a.key)}>OK</button>
          </div>
        ))}
        {screens[page] || screens.Dashboard}
      </main>
    </div>
  )
}
