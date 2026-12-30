import { useState } from 'react'
import CrudList from '../components/CrudList'
import { pretty, toKey } from '../lib/date'
import { remind, time } from '../lib/fields'

const fields = [
  { name: 'title', label: 'Title', required: true },
  { name: 'subject', label: 'Subject', required: true },
  { name: 'description', label: 'Description', type: 'textarea' },
  { name: 'due', label: 'Submission date', type: 'date', required: true },
  time,
  remind,
  { name: 'priority', label: 'Priority', options: ['High', 'Medium', 'Low'], initial: 'Medium' },
  { name: 'status', label: 'Status', options: ['Pending', 'In progress', 'Done'], initial: 'Pending' },
]
const rank = { High: 0, Medium: 1, Low: 2 }

export default function Assignments({ items, setItems, onStart }) {
  const [by, setBy] = useState('Due date')
  const sort = by === 'Priority'
    ? (a, b) => rank[a.priority] - rank[b.priority] || a.due.localeCompare(b.due)
    : (a, b) => a.due.localeCompare(b.due)

  return (
    <>
      <h1>Activities</h1>
      <p>
        Sort by{' '}
        <select value={by} onChange={(e) => setBy(e.target.value)}>
          <option>Due date</option>
          <option>Priority</option>
        </select>
      </p>
      <CrudList fields={fields} items={items} setItems={setItems} sort={sort} empty="No assignments yet." addLabel="Add assignment" remindOn="due"
        render={(a, update) => {
          const done = a.status === 'Done'
          const overdue = !done && a.due < toKey()
          return (
            <>
            <label className="check">
              <input type="checkbox" checked={done}
                onChange={() => update(a.id, { status: done ? 'Pending' : 'Done' })} />
              <span>
                <b className={done ? 'done' : ''}>{a.title}</b> ({a.subject})
                <br />
                <small className={overdue ? 'overdue' : 'muted'}>
                  {overdue ? 'Overdue: ' : 'Due '}{pretty(a.due)} {a.time} · {a.priority} · {a.status}{a.remind === 'Yes' && ' 🔔'}
                </small>
                {a.description && <><br /><small>{a.description}</small></>}
              </span>
            </label>
            {!done && <button className="primary start" onClick={() => onStart(a)}>▶ Start working</button>}
            </>
          )
        }} />
    </>
  )
}
