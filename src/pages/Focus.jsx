import { useEffect, useRef, useState } from 'react'
import Icon from '../components/Icon'
import { duration, toKey } from '../lib/date'

export default function Focus({ timer, subjects, todos, go }) {
  const { sessions } = timer
  const previousSessionCount = useRef(sessions.length)
  const [celebrate, setCelebrate] = useState(false)
  const today = toKey()
  const tasks = todos.filter((t) => !t.done && t.date <= today).map((t) => t.title)
  const names = [...new Set([...subjects.map((s) => s.name), ...tasks, timer.subject].filter(Boolean))]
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
      <h1>Focus</h1>
      <div className="card center focus-card">
        <p className="muted">{timer.mode === 'focus' ? 'Your focus time' : 'A little breather'}</p>
        <div className="timer-ring" style={{ '--progress': `${progress}%` }}>
          <div className="timer-ring-inner">
            <p className="muted">{timer.mode === 'focus' ? 'FOCUS' : 'BREAK'}</p>
            <div className="clock">{mm}:{ss}</div>
          </div>
        </div>
        {celebrate && <p className="timer-celebration" role="status"><Icon name="check" size={16} /> Focus session complete — lovely work!</p>}
        <select aria-label="Subject or task" value={timer.subject} disabled={timer.started}
          onChange={(e) => timer.setSubject(e.target.value)}>
          <option value="">Subject / task</option>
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

    </>
  )
}
