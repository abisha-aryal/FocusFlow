import Icon from '../components/Icon'
import { addDays, pretty, toKey } from '../lib/date'

export const NAME = 'Abisha'
const PRIORITY = { High: 0, Medium: 1, Low: 2 }

// Monday to Sunday of the week that contains `key`, moved by `offset` weeks
const weekOf = (key, offset) => {
  const monday = addDays(key, -((new Date(key + 'T00:00:00').getDay() + 6) % 7) + offset * 7)
  return [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(monday, n))
}

export default function Dashboard({ go, timer, assignments, events, todos, setTodos, week, setWeek, openDay }) {
  const today = toKey()
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good Morning' : hour < 18 ? 'Good Afternoon' : 'Good Evening'
  const tasks = todos
    .filter((t) => t.date === today || (t.date < today && (!t.done || t.doneOn === today)))
    .sort((a, b) => a.done - b.done || Number(a.list === 'Consider') - Number(b.list === 'Consider'))
  const upcoming = assignments.filter((a) => a.status !== 'Done').sort((a, b) => a.due.localeCompare(b.due))
  const next = tasks.find((t) => !t.done)
  const subject = timer.subject || next?.title || ''
  const headline = timer.subject ? `Study ${timer.subject}` : next?.title || 'Pick a subject and begin'
  const clock = `${String(Math.floor(timer.left / 60)).padStart(2, '0')}:${String(timer.left % 60).padStart(2, '0')}`
  const count = (day) =>
    events.filter((e) => e.date === day).length +
    todos.filter((t) => t.date === day).length +
    assignments.filter((a) => a.due === day).length

  const start = () => {
    if (!timer.started) timer.setSubject(subject)
    if (!timer.running) timer.start()
    go('Focus')
  }
  const toggle = (id) =>
    setTodos((all) => all.map((t) => (t.id === id ? { ...t, done: !t.done, doneOn: t.done ? null : today } : t)))
  const tag = (t) => (t.list === 'Consider' ? ['Low', 'low'] : ['High', 'high'])
  const when = (d) => (d < today ? 'Overdue' : d === today ? 'Today' : d === addDays(today, 1) ? 'Tomorrow' : pretty(d))

  return (
    <>
      <header className="hello">
        <div>
          <h1>{greeting}, {NAME}! <span aria-hidden="true">👋</span></h1>
          <p className="muted">Let's make today productive.</p>
        </div>
        <span className="date-chip">
          <Icon name="calendar" size={18} />
          {new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
        </span>
        <button className="avatar" onClick={() => go('Settings')} aria-label="Settings">{NAME[0]}</button>
      </header>

      <section className="hero">
        <div className="dial">{clock}</div>
        <div className="hero-text">
          <h2>Focus Today</h2>
          <p className="muted">{headline}</p>
          <button className="primary" onClick={start}>
            <Icon name="play" size={16} /> {timer.running ? 'Open Focus Session' : 'Start Focus Session'}
          </button>
        </div>
        <button className="history-link" onClick={() => go('History')}>
          <Icon name="chart" size={28} />
          <span><b>History</b><small className="muted">Your study time</small></span>
          <span aria-hidden="true">›</span>
        </button>
      </section>

      <section className="card">
        <div className="card-head">
          <h3><Icon name="calendar" /> {week ? 'Timetable' : "This Week's Timetable"}</h3>
          <button className="round" onClick={() => setWeek(week - 1)} aria-label="Previous week">‹</button>
          <button className="plain" onClick={() => setWeek(0)}>
            {week === 0 ? 'This Week' : `${week > 0 ? '+' : ''}${week} week`}
          </button>
          <button className="round" onClick={() => setWeek(week + 1)} aria-label="Next week">›</button>
        </div>
        <div className="strip">
          {weekOf(today, week).map((d) => (
            <button key={d} className={d === today ? 'now' : ''} onClick={() => openDay(d)}>
              <b>{pretty(d).split(/[, ]/)[0]}</b>
              <strong>{Number(d.slice(8))}</strong>
              <small>{count(d) ? <>{count(d)}<em> {count(d) === 1 ? 'Activity' : 'Activities'}</em></> : <>–<em> Free</em></>}</small>
            </button>
          ))}
        </div>
      </section>

      <div className="columns">
        <section className="card">
          <div className="card-head">
            <h3><Icon name="tasks" /> Today's Tasks</h3>
            <button className="link" onClick={() => go('Tasks')}>View All →</button>
          </div>
          {tasks.length === 0 && <p className="muted empty">No tasks for today.</p>}
          {tasks.slice(0, 5).map((t) => (
            <label className="line" key={t.id}>
              <input type="checkbox" checked={!!t.done} onChange={() => toggle(t.id)} />
              <span className={'grow' + (t.done ? ' done' : '')}>{t.title}</span>
              <span className={'pill ' + tag(t)[1]}>{tag(t)[0]}</span>
            </label>
          ))}
        </section>

        <section className="card">
          <div className="card-head">
            <h3><Icon name="clip" /> Upcoming Activities</h3>
            <button className="link" onClick={() => go('Activities')}>View All →</button>
          </div>
          {upcoming.length === 0 && <p className="muted empty">Nothing due.</p>}
          {upcoming.slice(0, 3)
            .sort((a, b) => a.due.localeCompare(b.due) || PRIORITY[a.priority] - PRIORITY[b.priority])
            .map((a) => (
              <div className="due" key={a.id}>
                <span className="grow"><b>{a.title}</b><small className="muted">{a.subject} · Due {pretty(a.due)}</small></span>
                <span className="pill low">{when(a.due)}</span>
              </div>
            ))}
        </section>
      </div>
    </>
  )
}
