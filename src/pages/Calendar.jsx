import { useState } from 'react'
import NepaliDate from 'nepali-date-converter'
import { addDays, formatTime, fromKey, isAssignmentComplete, pretty, toKey, weekStart } from '../lib/date'

export default function Calendar({
  items, tasks = [], topics = [], assignments = [], subjects = [], initialDay,
}) {
  const [day, setDay] = useState(initialDay || toKey())
  const [view, setView] = useState(initialDay ? 'Day' : 'Week')
  const start = view === 'Month' ? weekStart(`${day.slice(0, 7)}-01`) : weekStart(day)
  const days = view === 'Month'
    ? Array.from({ length: 42 }, (_, index) => addDays(start, index))
    : view === 'Week' ? [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(start, n)) : [day]
  const move = (offset) => {
    if (view !== 'Month') {
      setDay(addDays(day, offset * (view === 'Week' ? 7 : 1)))
      return
    }
    const date = fromKey(day)
    date.setDate(1)
    date.setMonth(date.getMonth() + offset)
    setDay(toKey(date))
  }
  const subjectNames = new Map(subjects.map((subject) => [subject.id, subject.name]))
  const byTime = (a, b) => (a.time || '99:99').localeCompare(b.time || '99:99')
  const entries = (date) => [
    ...topics.filter((topic) => topic.date === date).map((topic) => ({
      id: `topic-${topic.id}`,
      title: `${subjectNames.get(topic.subjectId) ? `${subjectNames.get(topic.subjectId)} · ` : ''}${topic.title || topic.topic || 'Learning topic'}`,
      time: topic.time,
      end: topic.end,
      category: 'Learning',
      done: topic.kind ? Boolean(topic.done) : topic.status === 'Completed',
    })),
    ...assignments.filter((assignment) =>
      assignment.workDate === date && !isAssignmentComplete(assignment.status)).map((assignment) => ({
      id: `assignment-work-${assignment.id}`,
      title: assignment.subject || assignment.title || 'Assignment',
      time: assignment.workTime,
      end: assignment.workEnd,
      category: 'Planned work',
      done: false,
    })),
    ...assignments.filter((assignment) =>
      assignment.due === date && !isAssignmentComplete(assignment.status)).map((assignment) => ({
      id: `assignment-deadline-${assignment.id}`,
      title: assignment.subject || assignment.title || 'Assignment',
      time: assignment.time,
      category: 'Deadline',
      done: false,
    })),
    ...tasks.filter((task) => task.date === date).map((task) => ({
      id: `task-${task.id}`,
      title: task.title,
      time: task.time,
      end: task.end,
      category: 'To-do',
      done: Boolean(task.done),
    })),
    ...items.filter((item) => item.date === date).map((item) => ({
      id: `activity-${item.id}`,
      title: item.title,
      time: item.time,
      end: item.end,
      category: item.category || 'Activity',
      done: Boolean(item.done),
    })),
  ].sort(byTime)
  const selectedNepaliDate = new NepaliDate(new Date(`${day}T12:00:00`)).format('ddd, DD MMMM YYYY', 'np')
  const datedEntries = days.map((date) => ({ date, entries: entries(date) }))
    .filter(({ entries: dayEntries }) => dayEntries.length > 0)

  return (
    <div className="planner-page">
      <h1>Planner</h1>
      <div className="planner-toolbar">
        <div className="planner-view-controls" role="group" aria-label="Calendar view">
          {['Day', 'Week', 'Month'].map((value) => (
            <button key={value} className={view === value ? 'active' : ''}
              aria-pressed={view === value} onClick={() => setView(value)}>{value}</button>
          ))}
        </div>
        <div className="planner-date-controls" role="group" aria-label="Calendar date">
          <button aria-label="Previous" onClick={() => move(-1)}>Previous</button>
          <button onClick={() => setDay(toKey())}>Today</button>
          <button aria-label="Next" onClick={() => move(1)}>Next</button>
        </div>
      </div>
      {view === 'Month' && (
        <div className="planner-weekdays">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((name) => <b key={name}>{name}</b>)}
        </div>
      )}
      <div className={`planner-calendar ${view.toLowerCase()}`}>
        {days.map((date) => (
          <button type="button" key={date}
            className={'card planner-day-card' + (date === toKey() ? ' today' : '') +
              (view === 'Month' && date.slice(0, 7) !== day.slice(0, 7) ? ' outside-month' : '')}
            aria-label={view === 'Month' ? pretty(date) : undefined}
            onClick={() => { setDay(date); setView('Day') }}>
            <span className="planner-day-heading">
              <b>{view === 'Month' ? fromKey(date).getDate() : pretty(date)}</b>
            </span>
            {view === 'Month' ? (
              <>
                <small className="nepali-day" lang="ne">
                  {new NepaliDate(new Date(`${date}T12:00:00`)).getDate()}
                </small>
                {!!entries(date).length && <span className="calendar-day-count">{entries(date).length}</span>}
              </>
            ) : entries(date).length > 0 ? (
              <span className="planner-day-items">
                {entries(date).map((entry) => (
                  <span className="planner-day-item" key={entry.id}>
                    <time>{formatTime(entry.time) || 'Any time'}</time>
                    <span className={entry.done ? 'done' : ''}>{entry.title}</span>
                    <small>{entry.category}</small>
                  </span>
                ))}
              </span>
            ) : <span className="planner-day-empty">No items</span>}
            {view !== 'Month' && entries(date).length > 0 && (
              <small className="planner-day-count">{entries(date).length} items</small>
            )}
          </button>
        ))}
      </div>
      <h2 className="planner-range-heading">{view === 'Month'
        ? fromKey(day).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
        : view === 'Week' ? 'This Week' : pretty(day)}</h2>
      <p className="muted planner-nepali-date" lang="ne">{selectedNepaliDate}</p>
      {datedEntries.length ? datedEntries.map(({ date, entries: dayEntries }) => (
        <section className="card planner-date-section" key={date}>
          <h3>{pretty(date)}</h3>
          {dayEntries.map((entry) => (
            <div className="planner-entry-row" key={entry.id}>
              <time>{formatTime(entry.time) || 'Any time'}</time>
              <span className="planner-entry-content">
                <b className={entry.done ? 'done' : ''}>{entry.title}</b>
                <small className="tag">{entry.category}</small>
                {entry.end && <small className="muted"> until {formatTime(entry.end)}</small>}
              </span>
            </div>
          ))}
        </section>
      )) : (
        <p className="muted empty">
          Nothing planned {view === 'Week' ? 'this week' : 'for this date'} yet. Choose study times or plan assignment work to see them here.
        </p>
      )}
    </div>
  )
}
