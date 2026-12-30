import { useState } from 'react'
import CrudList from '../components/CrudList'
import { addDays, pretty, toKey, weekStart } from '../lib/date'
import { remind, time } from '../lib/fields'

export default function Calendar({ items, setItems, initialDay }) {
  const [day, setDay] = useState(initialDay || toKey())
  const [view, setView] = useState(initialDay ? 'Day' : 'Week')
  const start = weekStart(day)
  const days = view === 'Week' ? [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(start, n)) : [day]
  const step = view === 'Week' ? 7 : 1
  const byTime = (a, b) => (a.time || '').localeCompare(b.time || '')
  const fields = [
    { name: 'title', label: 'Activity', required: true },
    { name: 'date', label: 'Date', type: 'date', required: true, initial: day },
    time,
    { name: 'category', label: 'Category', options: ['Study', 'Learning', 'Personal', 'Event'], initial: 'Study' },
    remind,
  ]

  return (
    <>
      <h1>Schedule</h1>
      <div className="row">
        {['Week', 'Day'].map((v) => (
          <button key={v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>{v}</button>
        ))}
        <button onClick={() => setDay(addDays(day, -step))}>Previous</button>
        <button onClick={() => setDay(toKey())}>Today</button>
        <button onClick={() => setDay(addDays(day, step))}>Next</button>
      </div>
      <div className={view === 'Week' ? 'week' : ''}>
        {days.map((d) => (
          <div key={d} className={'card day' + (d === toKey() ? ' today' : '')}
            onClick={() => { setDay(d); setView('Day') }}>
            <b>{pretty(d)}</b>
            {items.filter((i) => i.date === d).sort(byTime).map((i) => (
              <p key={i.id}><small className={i.done ? 'done' : ''}>{i.time} {i.title} <span className="tag">{i.category}</span></small></p>
            ))}
          </div>
        ))}
      </div>
      <h2>{view === 'Week' ? 'This week' : pretty(day)}</h2>
      <CrudList key={day + view} fields={fields} items={items} setItems={setItems}
        filter={(i) => days.includes(i.date)}
        sort={(a, b) => a.date.localeCompare(b.date) || byTime(a, b)}
        empty="Nothing planned." addLabel="Add activity" remindOn="date"
        render={(i, update) => (
          <label className="check">
            <input type="checkbox" checked={!!i.done} onChange={() => update(i.id, { done: !i.done })} />
            <span>
              <b className={i.done ? 'done' : ''}>{i.title}</b><br />
              <small className="muted">{pretty(i.date)} {i.time} · {i.category}{i.remind === 'Yes' && ' 🔔'}</small>
            </span>
          </label>
        )} />
    </>
  )
}
