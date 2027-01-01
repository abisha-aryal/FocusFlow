import { useEffect, useRef, useState } from 'react'
import { activateAccount, useStored, newId } from './lib/storage'
import { API, enablePush, fetchPreferences, fetchSession, logout, startSync, syncNow } from './lib/sync'
import { LEGACY_IMPORT_DECISION, mergeBackup, readLegacyBackup } from './lib/backup'
import { isAssignmentComplete, toKey } from './lib/date'
import { useReminders } from './hooks/useReminders'
import { useTimer } from './hooks/useTimer'
import Icon from './components/Icon'
import Dashboard from './pages/Dashboard'
import Focus from './pages/Focus'
import Assignments from './pages/Assignments'
import Study from './pages/Study'
import Calendar from './pages/Calendar'
import Learning from './pages/Learning'
import Todos from './pages/Todos'
import History from './pages/History'
import More from './pages/More'
import Auth from './pages/Auth'
import Settings from './pages/Settings'

const NAV = [
  { name: 'Dashboard', page: 'Dashboard', icon: 'home' },
  {
    name: 'Tasks',
    page: 'Tasks',
    icon: 'tasks',
    children: [
      { name: 'My Learning', page: 'Study', icon: 'cap' },
      { name: 'Assignments', page: 'Activities', icon: 'file' },
      { name: 'General Tasks', page: 'Tasks', icon: 'tasks' },
    ],
  },
  { name: 'Planner', page: 'Schedule', icon: 'calendar' },
  { name: 'Focus Room', page: 'Focus', ariaLabel: 'Focus', icon: 'play' },
  {
    name: 'Review',
    page: 'ReviewOverview',
    icon: 'chart',
    children: [
      { name: 'Overview', page: 'ReviewOverview', icon: 'chart' },
      { name: 'Time', page: 'ReviewTime', icon: 'clock' },
      { name: 'Tasks', page: 'ReviewTasks', icon: 'tasks' },
      { name: 'Subjects', page: 'ReviewSubjects', icon: 'cap' },
      { name: 'Insights', page: 'ReviewInsights', icon: 'insights' },
    ],
  },
  { name: 'Settings', page: 'Settings', icon: 'gear' },
]
const MOBILE_NAV = [
  ['Dashboard', 'Today', 'home'],
  ['Schedule', 'Plan', 'calendar'],
  ['Tasks', 'Tasks', 'tasks'],
  ['Focus', 'Focus', 'play'],
  ['More', 'More', 'gear'],
]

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
  const [user, setUser] = useStored('user', null)
  const [preferences, setPreferences] = useStored('preferences', { theme: 'light' })
  const [syncStatus, setSyncStatus] = useStored('syncStatus', '')
  const [authState, setAuthState] = useState(user ? 'authenticated' : API ? 'checking' : 'unauthenticated')
  const [legacyImport, setLegacyImport] = useState(null)
  const logoutRequested = useRef(false)
  const [openGroups, setOpenGroups] = useState({ Tasks: true, Planner: true, Review: true })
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
    fetchPreferences()
      .then((data) => {
        if (!active) return
        setUser(data.user)
        setPreferences(data.settings)
      })
      .catch(() => {
        if (active) setSyncStatus('Offline, will sync later')
      })
    return () => { active = false }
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
      const current = { assignments, subjects, topics, events, goals, todos, sessions }
      const result = mergeBackup(current, legacyImport.backup)
      setAssignments(result.collections.assignments)
      setSubjects(result.collections.subjects)
      setTopics(result.collections.topics)
      setEvents(result.collections.events)
      setGoals(result.collections.goals)
      setTodos(result.collections.todos)
      setSessions(result.collections.sessions)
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
    setTodos((all) => all.some((t) => t.assignmentId === a.id && !t.done)
      ? all.map((t) => (t.assignmentId === a.id && !t.done ? { ...t, date: toKey() } : t))
      : [...all, { id: newId(), assignmentId: a.id, title, date: toKey(), list: 'Most important', done: false }])
    setAssignments((all) => all.map((i) => (i.id === a.id ? { ...i, status: 'In Progress' } : i)))
    if (!timer.started) timer.setSubject(title)
    go('Focus')
  }

  const screens = {
    Dashboard: <Dashboard go={go} timer={timer} assignments={assignments} events={events} todos={todos}
      setAssignments={setAssignments} setTodos={setTodos} subjects={subjects} topics={topics} setTopics={setTopics}
      preferences={preferences} week={week} setWeek={setWeek} openDay={openDay} />,
    Focus: <Focus timer={timer} subjects={subjects} todos={todos} go={go} />,
    Tasks: <Todos items={todos} setItems={setTodos} />,
    Activities: <Assignments items={assignments} setItems={setAssignments} subjects={subjects} onStart={startAssignment} />,
    Schedule: <Calendar key={day} initialDay={day} items={events} setItems={setEvents}
      tasks={todos} setTasks={setTodos} assignments={assignments} />,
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
        <button className="brand" onClick={() => go('Dashboard')}>
          <Icon name="cap" size={30} />
          <b>FocusFlow</b>
          <small>Plan · Learn · Grow</small>
        </button>
        <div className="desktop-nav">
          {NAV.map((item) => item.children ? (
            <details key={item.name} open={openGroups[item.name]}
              onToggle={(event) => {
                const isOpen = event.currentTarget.open
                setOpenGroups((current) => current[item.name] === isOpen
                  ? current
                  : { ...current, [item.name]: isOpen })
              }}>
              <summary aria-label={item.ariaLabel || item.name}
                className={item.page === page || item.children.some((child) => child.page === page) ? 'active' : ''}
                onClick={() => go(item.page)}>
                <Icon name={item.icon} /><span>{item.name}</span><Icon name="chevronDown" size={15} />
              </summary>
              <div className="nav-children">
                {item.children.map((child) => (
                  <button key={child.name} className={child.page === page ? 'active' : ''}
                    aria-label={child.ariaLabel}
                    aria-current={child.page === page ? 'page' : undefined}
                    onClick={() => go(child.page)}>
                    <Icon name={child.icon} size={15} /><span>{child.name}</span>
                  </button>
                ))}
              </div>
            </details>
          ) : (
            <button key={item.name} className={item.page === page ? 'active' : ''}
              aria-label={item.ariaLabel}
              aria-current={item.page === page ? 'page' : undefined}
              onClick={() => go(item.page)}>
              <Icon name={item.icon} /><span>{item.name}</span>
            </button>
          ))}
        </div>
        <button className="nav-account" onClick={() => go('Settings')}>
          <span className="nav-avatar">{user?.name?.[0] || 'A'}</span>
          <span className="nav-account-name">{user?.name || 'My account'}</span>
          <Icon name="chevronDown" size={15} />
        </button>
        <div className="mobile-nav">
          {MOBILE_NAV.map(([route, label, icon]) => (
            <button key={route} className={route === page ? 'active' : ''}
              aria-label={route} aria-current={route === page ? 'page' : undefined}
              onClick={() => go(route)}>
              <Icon name={icon} /><span>{label}</span>
            </button>
          ))}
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
