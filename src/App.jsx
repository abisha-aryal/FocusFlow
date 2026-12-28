import { useEffect, useState } from 'react'
import { useStored } from './lib/storage'
import { startSync } from './lib/sync'
import { useReminders } from './hooks/useReminders'
import Settings from './pages/Settings'
import { useTimer } from './hooks/useTimer'
import Dashboard from './pages/Dashboard'
import Focus from './pages/Focus'
import Assignments from './pages/Assignments'
import Study from './pages/Study'
import Calendar from './pages/Calendar'
import Learning from './pages/Learning'
import Todos from './pages/Todos'

const PAGES = ['Dashboard', 'Focus', 'Assignments', 'Study', 'Calendar', 'Learning', 'To-do', 'Sync']
const PAGE_META = {
  Dashboard: ['🏡', 'dashboard'],
  Focus: ['⏳', 'focus'],
  Assignments: ['📝', 'assignments'],
  Study: ['📚', 'study'],
  Calendar: ['🗓️', 'calendar'],
  Learning: ['🌱', 'learning'],
  'To-do': ['✅', 'todo'],
  Sync: ['🔄', 'sync'],
}

const LABELS = { Calendar: 'Schedule', Learning: 'Checkout!!', 'To-do': 'Tasks' }

export default function App() {
  const [page, setPage] = useStored('page', 'Dashboard')
  const timer = useTimer() // lives here so it keeps running across pages
  const [assignments, setAssignments] = useStored('assignments', [])
  const [subjects, setSubjects] = useStored('subjects', [])
  const [topics, setTopics] = useStored('topics', [])
  const [events, setEvents] = useStored('events', [])
  const [goals, setGoals] = useStored('goals', [])
  const [todos, setTodos] = useStored('todos', [])
  const [alerts, dismiss] = useReminders()
  useEffect(() => startSync(), [])
  // re-render each minute so "today" changes after midnight
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 60000)
    return () => clearInterval(id)
  }, [])

  const screens = {
    Dashboard: <Dashboard go={setPage} sessions={timer.sessions} assignments={assignments}
      subjects={subjects} topics={topics} events={events} todos={todos} goals={goals} />,
    Focus: <Focus timer={timer} subjects={subjects} todos={todos} />,
    Assignments: <Assignments items={assignments} setItems={setAssignments} />,
    Study: <Study subjects={subjects} setSubjects={setSubjects} topics={topics} setTopics={setTopics} />,
    Calendar: <Calendar items={events} setItems={setEvents} />,
    Learning: <Learning items={goals} setItems={setGoals} />,
    'To-do': <Todos items={todos} setItems={setTodos} />,
    Sync: <Settings />,
  }

  return (
    <div className="layout">
      <nav aria-label="Main navigation">
        <h2>FocusFlow</h2>
        {PAGES.map((p) => (
          <button key={p} className={`nav-${PAGE_META[p][1]}${p === page ? ' active' : ''}`}
            onClick={() => setPage(p)} aria-current={p === page ? 'page' : undefined}>
            <span aria-hidden="true">{PAGE_META[p][0]} </span>{LABELS[p] || p}
          </button>
        ))}
      </nav>
      <main className={`page-${PAGE_META[page]?.[1] || 'dashboard'}`}>
        {alerts.map((a) => (
          <div className="card item" role="alert" key={a.key}>
            <b className="grow">🔔 {a.text}</b>
            <button onClick={() => dismiss(a.key)}>OK</button>
          </div>
        ))}
        {screens[page]}
      </main>
    </div>
  )
}
