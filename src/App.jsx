import { useEffect, useState } from 'react'
import { useStored, newId } from './lib/storage'
import { enablePush, logout, startSync } from './lib/sync'
import { toKey } from './lib/date'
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

// [page, icon, show in the phone's bottom bar]
const NAV = [
  ['Home', 'home', true],
  ['Focus', 'play', true],
  ['Tasks', 'tasks', true],
  ['Activities', 'clip', true],
  ['Schedule', 'calendar', true],
  ['History', 'chart', false],
  ['Settings', 'gear', true],
]

export default function App() {
  const [page, setPage] = useStored('view', 'Home')
  const timer = useTimer() // lives here so it keeps running across pages
  const [assignments, setAssignments] = useStored('assignments', [])
  const [subjects, setSubjects] = useStored('subjects', [])
  const [topics, setTopics] = useStored('topics', [])
  const [events, setEvents] = useStored('events', [])
  const [goals, setGoals] = useStored('goals', [])
  const [todos, setTodos] = useStored('todos', [])
  const [token] = useStored('token', '')
  const [week, setWeek] = useState(0)
  const [day, setDay] = useState(null)
  const [alerts, dismiss] = useReminders()
  useEffect(() => startSync(), [])
  useEffect(() => { enablePush() }, [token])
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

  // starting an assignment puts it in today's tasks and links it to the timer
  const startAssignment = (a) => {
    const title = `${a.subject}: ${a.title}`
    setTodos((all) => all.some((t) => t.assignmentId === a.id && !t.done)
      ? all.map((t) => (t.assignmentId === a.id && !t.done ? { ...t, date: toKey() } : t))
      : [...all, { id: newId(), assignmentId: a.id, title, date: toKey(), list: 'Most important', done: false }])
    setAssignments((all) => all.map((i) => (i.id === a.id ? { ...i, status: 'In progress' } : i)))
    if (!timer.started) timer.setSubject(title)
    go('Focus')
  }

  const screens = {
    Home: <Dashboard go={go} timer={timer} assignments={assignments} events={events} todos={todos}
      setTodos={setTodos} week={week} setWeek={setWeek} openDay={openDay} />,
    Focus: <Focus timer={timer} subjects={subjects} todos={todos} go={go} />,
    Tasks: <Todos items={todos} setItems={setTodos} />,
    Activities: <Assignments items={assignments} setItems={setAssignments} onStart={startAssignment} />,
    Schedule: <Calendar key={day} initialDay={day} items={events} setItems={setEvents} />,
    History: <History timer={timer} />,
    Settings: <More go={go} />,
    Study: <Study subjects={subjects} setSubjects={setSubjects} topics={topics} setTopics={setTopics} />,
    Checkout: <Learning items={goals} setItems={setGoals} />,
  }

  return (
    <div className="layout">
      <nav aria-label="Main navigation">
        <button className="brand" onClick={() => go('Home')}>
          <Icon name="cap" size={46} />
          <b>FocusFlow</b>
        </button>
        {NAV.map(([name, icon, phone]) => (
          <button key={name} className={(name === page ? 'active' : '') + (phone ? '' : ' wide-only')}
            onClick={() => go(name)} aria-current={name === page ? 'page' : undefined}>
            <Icon name={icon} /> <span>{name}</span>
          </button>
        ))}
        {token && (
          <button className="wide-only" onClick={logout}><Icon name="logout" /> <span>Logout</span></button>
        )}
      </nav>
      <main>
        {alerts.map((a) => (
          <div className="card item alert" role="alert" key={a.key}>
            <b className="grow">🔔 {a.text}</b>
            <button onClick={() => dismiss(a.key)}>OK</button>
          </div>
        ))}
        {screens[page] || screens.Home}
      </main>
    </div>
  )
}
