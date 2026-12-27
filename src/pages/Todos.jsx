import { useState } from 'react'
import CrudList from '../components/CrudList'
import { addDays, pretty, toKey } from '../lib/date'

export default function Todos({ items, setItems }) {
  const [view, setView] = useState('Today')
  const today = toKey()
  const tomorrow = addDays(today, 1)
  const filters = {
    // unfinished tasks from earlier days stay in Today
    Today: (t) => t.date === today || (t.date < today && (!t.done || t.doneOn === today)),
    Tomorrow: (t) => t.date === tomorrow,
    Upcoming: (t) => t.date > tomorrow,
    All: () => true,
  }
  const fields = [
    { name: 'title', label: 'Task', required: true },
    { name: 'date', label: 'Date', type: 'date', required: true, initial: view === 'Tomorrow' ? tomorrow : today },
  ]

  return (
    <>
      <h1>Daily To-do</h1>
      <div className="row">
        {Object.keys(filters).map((v) => (
          <button key={v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>{v}</button>
        ))}
      </div>
      <CrudList key={view} fields={fields} items={items} setItems={setItems} filter={filters[view]}
        extra={{ done: false }} sort={(a, b) => a.done - b.done || a.date.localeCompare(b.date)}
        empty="No tasks here."
        render={(t, update) => (
          <label className="check">
            <input type="checkbox" checked={t.done}
              onChange={() => update(t.id, { done: !t.done, doneOn: t.done ? null : today })} />
            <span>
              <span className={t.done ? 'done' : ''}>{t.title}</span><br />
              <small className={!t.done && t.date < today ? 'overdue' : 'muted'}>{pretty(t.date)}</small>
            </span>
          </label>
        )} />
    </>
  )
}
