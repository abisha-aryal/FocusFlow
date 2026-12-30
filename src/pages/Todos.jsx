import { useState } from 'react'
import CrudList from '../components/CrudList'
import { addDays, pretty, toKey } from '../lib/date'
import { remind, time } from '../lib/fields'

const LISTS = ['Most important', 'Consider']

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
  const all = (list) => [
    { name: 'title', label: 'Task', required: true },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'date', label: 'Date', type: 'date', required: true, initial: view === 'Tomorrow' ? tomorrow : today },
    { ...time, label: 'Start time' },
    { name: 'end', label: 'End time', type: 'time' },
    { ...remind, label: 'Remind me' },
    { name: 'list', label: 'List', options: LISTS, initial: list },
  ]
  // "to consider" items are quick notes, so they have no description
  const fields = (list) => all(list).filter((f) => list !== 'Consider' || f.name !== 'description')
  const order = (a, b) =>
    a.done - b.done || a.date.localeCompare(b.date) || (a.time || '99').localeCompare(b.time || '99')

  return (
    <>
      <h1>Tasks</h1>
      <div className="row">
        {Object.keys(filters).map((v) => (
          <button key={v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>{v}</button>
        ))}
      </div>
      <div className="columns">
        {LISTS.map((list) => (
          <section key={list} className="card">
            <h2>{list === 'Consider' ? 'To consider' : 'Compulsory'}</h2>
            <p className="muted">
              {list === 'Consider' ? 'Small things: help mummy, check something out, bathing' : 'The things that matter most'}
            </p>
            <CrudList key={view} fields={fields(list)} items={items} setItems={setItems}
              addLabel="Add task" remindOn="date"
              filter={(t) => (t.list || LISTS[0]) === list && filters[view](t)}
              extra={{ done: false }} sort={order} empty="No tasks here."
              render={(t, update) => (
                <label className="check">
                  <input type="checkbox" checked={t.done}
                    onChange={() => update(t.id, { done: !t.done, doneOn: t.done ? null : today })} />
                  <span>
                    <span className={t.done ? 'done' : ''}>{t.title}</span><br />
                    <small className={!t.done && t.date < today ? 'overdue' : 'muted'}>
                      {pretty(t.date)} {t.time}{t.end && `–${t.end}`}{t.remind === 'Yes' && ' 🔔'}
                    </small>
                    {t.description && <><br /><small>{t.description}</small></>}
                  </span>
                </label>
              )} />
          </section>
        ))}
      </div>
    </>
  )
}
