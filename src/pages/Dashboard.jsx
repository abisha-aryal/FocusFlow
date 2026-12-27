import { addDays, duration, pretty, toKey } from '../lib/date'

function Card({ title, icon, tone, lines, onClick }) {
  return (
    <div className={`card click stat-card ${tone}`} onClick={onClick}>
      <h3><span className="stat-icon" aria-hidden="true">{icon}</span>{title}</h3>
      {lines.length ? lines.map((l, i) => <p key={i}>{l}</p>) : (
        <p className="muted">🌷 Nothing here just yet</p>
      )}
    </div>
  )
}

export default function Dashboard({ go, sessions, assignments, subjects, topics, events, todos }) {
  const today = toKey()
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const focus = sessions.filter((s) => s.date === today).reduce((n, s) => n + s.seconds, 0)
  const todayTodos = todos.filter((t) => t.date === today || (t.date < today && (!t.done || t.doneOn === today)))
  const subjectName = (id) => subjects.find((s) => s.id === id)?.name
  const byDate = (key) => (a, b) => a[key].localeCompare(b[key])

  return (
    <>
      <h1>{greeting}, you’ve got this! ✨</h1>
      <p className="muted">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
      <div className="grid">
        <Card title="Focus today" icon="⏳" tone="tone-lavender" onClick={() => go('Focus')} lines={[duration(focus)]} />
        <Card title="Tasks done today" icon="✅" tone="tone-mint" onClick={() => go('To-do')}
          lines={[`${todayTodos.filter((t) => t.done).length} of ${todayTodos.length}`]} />
        <Card title="Today's schedule" icon="🗓️" tone="tone-peach" onClick={() => go('Calendar')}
          lines={events.filter((e) => e.date === today)
            .sort((a, b) => (a.time || '').localeCompare(b.time || ''))
            .map((e) => `${e.time} ${e.title}`)} />
        <Card title="Today's study plan" icon="📚" tone="tone-blue" onClick={() => go('Study')}
          lines={topics.filter((t) => t.date === today).map((t) => `${subjectName(t.subjectId)}: ${t.topic}`)} />
        <Card title="Assignment deadlines" icon="📝" tone="tone-rose" onClick={() => go('Assignments')}
          lines={assignments.filter((a) => a.status !== 'Done').sort(byDate('due')).slice(0, 5)
            .map((a) => `${a.due < today ? 'OVERDUE ' : ''}${a.subject}: ${a.title} (${pretty(a.due)})`)} />
        <Card title="Next 7 days" icon="🌈" tone="tone-lavender" onClick={() => go('Calendar')}
          lines={events.filter((e) => e.date > today && e.date <= addDays(today, 7))
            .sort(byDate('date')).slice(0, 5).map((e) => `${pretty(e.date)}: ${e.title}`)} />
      </div>
    </>
  )
}
