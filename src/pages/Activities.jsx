import CrudList from '../components/CrudList'
import Icon from '../components/Icon'
import { formatTime, pretty, toKey } from '../lib/date'
import { remind, time } from '../lib/fields'

const fields = [
  { name: 'title', label: 'Activity', required: true },
  { name: 'category', label: 'Type', options: [
    'Project', 'Outing', 'Personal', 'Event', 'Test', 'Exam', 'Holiday', 'Study', 'Learning',
  ], initial: 'Project' },
  { name: 'description', label: 'Details', type: 'textarea' },
  { name: 'date', label: 'Date', type: 'date', required: true, initial: toKey(), todayButton: true },
  { ...time, label: 'Start time' },
  { name: 'end', label: 'End time', type: 'time' },
  remind,
]

export default function Activities({ items, setItems }) {
  return (
    <>
      <h1>Activities</h1>
      <p className="muted">Projects, outings, and other things you want to keep track of. Dated activities appear in Planner.</p>
      <CrudList fields={fields} items={items} setItems={setItems} sort={(a, b) =>
        (a.date || '9999').localeCompare(b.date || '9999') || (a.time || '').localeCompare(b.time || '')}
      empty="No activities yet. Add a project or outing."
      addLabel="Add activity" remindOn="date"
      render={(activity) => (
        <div>
          <b>{activity.title}</b>
          <span className="tag">{activity.category || 'Event'}</span>
          {(activity.date || activity.time || activity.end) && (
            <small className="muted">
              {' '}{activity.date && pretty(activity.date)}{activity.date && activity.time ? ' · ' : ''}
              {formatTime(activity.time)}{activity.time && activity.end ? '–' : ''}{formatTime(activity.end)}
              {activity.remind === 'Yes' && <Icon name="bell" size={13} />}
            </small>
          )}
          {activity.description && <p>{activity.description}</p>}
        </div>
      )} />
    </>
  )
}
