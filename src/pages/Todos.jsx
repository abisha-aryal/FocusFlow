import { useState } from 'react'
import CrudList from '../components/CrudList'
import Icon from '../components/Icon'
import { addDays, formatTime, pretty, toKey } from '../lib/date'
import { taskFields, taskLists } from '../lib/fields'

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
  // "to consider" items are quick notes, so they have no description
  const fields = (list) => taskFields(view === 'Tomorrow' ? tomorrow : today, list)
    .filter((field) => list !== 'Consider' || field.name !== 'description')
  const order = (a, b) =>
    a.done - b.done || a.date.localeCompare(b.date) || (a.time || '99').localeCompare(b.time || '99')

  return (
    <>
      <h1>General Tasks</h1>
      <div className="row">
        {Object.keys(filters).map((v) => (
          <button key={v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>{v}</button>
        ))}
      </div>
      <div className="columns">
        {taskLists.map(({ value: list, label }) => (
          <section key={list} className="card">
            <h2>{label}</h2>
            <p className="muted">
              {list === 'Consider' ? 'For fun time, dancing, helping Mamu, and other personal tasks.' : 'The tasks you want to finish first.'}
            </p>
            <CrudList key={view} fields={fields(list)} items={items} setItems={setItems}
              addLabel="Add task" remindOn="date"
              filter={(t) => (t.list || taskLists[0].value) === list && filters[view](t)}
              extra={{ done: false }} sort={order} empty="No tasks here."
              render={(t, update) => (
                <label className="check">
                  <input type="checkbox" checked={t.done}
                    onChange={() => update(t.id, { done: !t.done, doneOn: t.done ? null : today })} />
                  <span>
                    <span className={t.done ? 'done' : ''}>{t.title}</span><br />
                    <small className={!t.done && t.date < today ? 'overdue' : 'muted'}>
                      {pretty(t.date)} {formatTime(t.time)}{t.time && t.end ? '–' : ''}{formatTime(t.end)}
                      {t.remind === 'Yes' && <Icon name="bell" size={13} />}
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
