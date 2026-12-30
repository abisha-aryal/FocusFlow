import { addDays, duration, pretty, toKey, weekStart } from '../lib/date'

const total = (list) => list.reduce((sum, s) => sum + s.seconds, 0)

export default function History({ timer }) {
  const { sessions } = timer
  const today = toKey()
  const week = [6, 5, 4, 3, 2, 1, 0].map((n) => {
    const day = addDays(today, -n)
    return [day, total(sessions.filter((s) => s.date === day))]
  })
  const most = Math.max(1, ...week.map(([, sec]) => sec))
  const bySubject = {}
  sessions.forEach((s) => {
    const key = s.subject || 'No subject'
    bySubject[key] = (bySubject[key] || 0) + s.seconds
  })
  const days = [...new Set(sessions.map((s) => s.date))].sort().reverse()
  const stats = [
    ['Today', total(sessions.filter((s) => s.date === today))],
    ['Yesterday', total(sessions.filter((s) => s.date === addDays(today, -1)))],
    ['This week', total(sessions.filter((s) => s.date >= weekStart(today)))],
    ['This month', total(sessions.filter((s) => s.date.startsWith(today.slice(0, 7))))],
    ['All time', total(sessions)],
  ]
  return (
    <>
      <h1>History</h1>
      <div className="grid">
        {stats.map(([label, value]) => (
          <div className="card" key={label}><p className="muted">{label}</p><h2>{duration(value)}</h2></div>
        ))}
      </div>

      <h2>Last 7 days</h2>
      <div className="card bars">
        {week.map(([day, sec]) => (
          <div key={day}>
            <small>{sec ? duration(sec) : ''}</small>
            <i style={{ height: `${(sec / most) * 90}px` }} />
            <small className="muted">{pretty(day).split(/[, ]/)[0]}</small>
          </div>
        ))}
      </div>

      <h2>By subject or task</h2>
      <div className="card">
        {Object.entries(bySubject).map(([name, sec]) => <p key={name}>{name}: <b>{duration(sec)}</b></p>)}
        {sessions.length === 0 && <p className="muted">🌱 No sessions yet — your first one starts whenever you’re ready.</p>}
      </div>

      <h2>By day</h2>
      {days.map((day) => {
        const list = sessions.filter((s) => s.date === day)
        return (
          <details className="card" key={day}>
            <summary>{pretty(day)}: {duration(total(list))}</summary>
            {list.map((s) => (
              <p className="row" key={s.id}>
                <span className="grow">{s.subject || 'No subject'}, {duration(s.seconds)}</span>
                <button onClick={() => timer.remove(s.id)}>Delete</button>
              </p>
            ))}
          </details>
        )
      })}
    </>
  )
}
