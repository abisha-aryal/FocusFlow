import { useEffect, useRef, useState } from 'react'
import { addDays, duration, pretty, toKey, weekStart } from '../lib/date'

const total = (list) => list.reduce((sum, s) => sum + s.seconds, 0)

export default function Focus({ timer, subjects }) {
  const { sessions } = timer
  const previousSessionCount = useRef(sessions.length)
  const [celebrate, setCelebrate] = useState(false)
  const today = toKey()
  const names = [...new Set([...subjects.map((s) => s.name), timer.subject].filter(Boolean))]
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
  ]
  const mm = String(Math.floor(timer.left / 60)).padStart(2, '0')
  const ss = String(timer.left % 60).padStart(2, '0')
  const timerLength = timer.mode === 'focus' ? 25 * 60 : 5 * 60
  const progress = Math.max(0, Math.min(100, ((timerLength - timer.left) / timerLength) * 100))

  useEffect(() => {
    if (sessions.length > previousSessionCount.current) {
      setCelebrate(true)
      const id = setTimeout(() => setCelebrate(false), 2600)
      previousSessionCount.current = sessions.length
      return () => clearTimeout(id)
    }
    previousSessionCount.current = sessions.length
  }, [sessions.length])

  return (
    <>
      <h1>Focus Tracker</h1>
      <div className="card center focus-card">
        <p className="muted">{timer.mode === 'focus' ? 'Your focus time' : 'A little breather'}</p>
        <div className="timer-ring" style={{ '--progress': `${progress}%` }}>
          <div className="timer-ring-inner">
            <p className="muted">{timer.mode === 'focus' ? 'FOCUS' : 'BREAK'}</p>
            <div className="clock">{mm}:{ss}</div>
          </div>
        </div>
        {celebrate && <p className="timer-celebration" role="status">🎉 Focus session complete — lovely work!</p>}
        <select aria-label="Subject" value={timer.subject} disabled={timer.started}
          onChange={(e) => timer.setSubject(e.target.value)}>
          <option value="">No subject</option>
          {names.map((n) => <option key={n}>{n}</option>)}
        </select>
        <div className="row middle">
          {timer.running ? (
            <button className="primary" onClick={timer.pause}>Pause</button>
          ) : (
            <button className="primary" onClick={timer.start}>{timer.started ? 'Resume' : 'Start'}</button>
          )}
          {timer.mode === 'focus' && timer.started && <button onClick={timer.stopAndSave}>Stop and save</button>}
          <button onClick={timer.reset}>Reset</button>
          <button onClick={timer.switchMode}>{timer.mode === 'focus' ? 'Take break' : 'Skip break'}</button>
        </div>
      </div>

      <div className="grid">
        {stats.map(([label, value]) => (
          <div className="card" key={label}><p className="muted">{label}</p><h2>{duration(value)}</h2></div>
        ))}
      </div>

      <h2>By subject</h2>
      <div className="card">
        {Object.entries(bySubject).map(([name, sec]) => <p key={name}>{name}: <b>{duration(sec)}</b></p>)}
        {sessions.length === 0 && <p className="muted">🌱 No sessions yet — your first one starts whenever you’re ready.</p>}
      </div>

      <h2>History</h2>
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
