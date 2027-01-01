import { useState } from 'react'
import CrudList from '../components/CrudList'
import Icon from '../components/Icon'
import { formatTime, isAssignmentComplete, pretty, toKey } from '../lib/date'
import { remind, time } from '../lib/fields'

const createFields = (subjects) => [
  {
    name: 'subject',
    label: 'Subject',
    options: ['', ...subjects.map((subject) => subject.name)],
    initial: '',
    required: true,
  },
  { name: 'description', label: 'Description', type: 'textarea' },
  { name: 'due', label: 'Due date', type: 'date', todayButton: true, required: true },
  { ...time, label: 'Due time' },
  remind,
  { name: 'priority', label: 'Priority', options: ['High', 'Medium', 'Low'], initial: 'Medium' },
  { name: 'status', label: 'Status', options: ['Pending', 'In Progress', 'Submitted', 'Completed'], initial: 'Pending' },
  { name: 'workDate', label: 'Suggested work date (optional)', type: 'date', todayButton: true },
  { name: 'workTime', label: 'Suggested work start time (optional)', type: 'time' },
  { name: 'workEnd', label: 'Suggested work end time (optional)', type: 'time' },
]
const rank = { High: 0, Medium: 1, Low: 2 }

export default function Assignments({ items, setItems, subjects = [], onStart }) {
  const [by, setBy] = useState('Due date')
  const fields = createFields(subjects)
  const sort = by === 'Priority'
    ? (a, b) => rank[a.priority] - rank[b.priority] || a.due.localeCompare(b.due)
    : (a, b) => a.due.localeCompare(b.due)

  return (
    <>
      <h1>Assignments</h1>
      <p>
        Sort by{' '}
        <select value={by} onChange={(e) => setBy(e.target.value)}>
          <option>Due date</option>
          <option>Priority</option>
        </select>
      </p>
      {!subjects.length && <p className="muted">Add a subject in My Learning before creating an assignment.</p>}
      <CrudList fields={fields} items={items} setItems={setItems} sort={sort} empty="No assignments yet."
        addLabel="Add assignment" remindOn="due" createItem={(item) => ({ ...item, title: item.subject })}
        render={(a, update) => {
          const done = isAssignmentComplete(a.status)
          const overdue = !done && a.due < toKey()
          return (
            <>
            <label className="check">
              <input type="checkbox" checked={done}
                onChange={() => update(a.id, { status: done ? 'Pending' : 'Completed' })} />
              <span>
                <b className={done ? 'done' : ''}>{a.subject || a.title}</b>
                <br />
                <small className={overdue ? 'overdue' : 'muted'}>
                  {overdue ? 'Overdue: ' : 'Due '}{pretty(a.due)} {formatTime(a.time)}
                  {' · '}{a.priority} · {overdue ? 'Overdue' : a.status}{a.remind === 'Yes' && <Icon name="bell" size={13} />}
                </small>
                {(a.workDate || a.workTime) && <><br /><small className="muted">
                  Work time: {a.workDate ? pretty(a.workDate) : 'Today'} {formatTime(a.workTime)}
                  {a.workTime && a.workEnd ? `–${formatTime(a.workEnd)}` : ''}
                </small></>}
                {a.description && <><br /><small>{a.description}</small></>}
              </span>
            </label>
            {!done && <button className="primary start" onClick={() => onStart(a)}><Icon name="play" size={16} /> Start working</button>}
            </>
          )
        }} />
    </>
  )
}
