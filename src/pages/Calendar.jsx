import { useEffect, useState } from 'react'
import NepaliDate from 'nepali-date-converter'
import CrudList from '../components/CrudList'
import Icon from '../components/Icon'
import { addDays, formatTime, fromKey, isAssignmentComplete, pretty, toKey, weekStart } from '../lib/date'
import { remind, taskFields as createTaskFields, time } from '../lib/fields'
import { loadNepaliHolidayMonth, NEPALI_HOLIDAY_SOURCE } from '../lib/nepali-holidays'

export default function Calendar({ items, setItems, tasks = [], setTasks, assignments = [], initialDay }) {
  const [day, setDay] = useState(initialDay || toKey())
  const [view, setView] = useState(initialDay ? 'Day' : 'Week')
  const [holidayFeed, setHolidayFeed] = useState({ holidays: [], loading: true, unavailable: [], stale: [] })
  const start = view === 'Month' ? weekStart(`${day.slice(0, 7)}-01`) : weekStart(day)
  const days = view === 'Month'
    ? Array.from({ length: 42 }, (_, index) => addDays(start, index))
    : view === 'Week' ? [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(start, n)) : [day]
  const nepaliMonths = [...new Set(days.map((date) => {
    const nepali = new NepaliDate(new Date(`${date}T12:00:00`))
    return `${nepali.getYear()}/${nepali.getMonth() + 1}`
  }))]
  const nepaliMonthSignature = nepaliMonths.join(',')
  useEffect(() => {
    const controller = new AbortController()
    setHolidayFeed({ holidays: [], loading: true, unavailable: [], stale: [] })
    Promise.all(nepaliMonths.map(async (monthKey) => {
      const [year, month] = monthKey.split('/').map(Number)
      try {
        return { monthKey, result: await loadNepaliHolidayMonth(year, month, controller.signal) }
      } catch {
        return { monthKey, result: null }
      }
    })).then((results) => {
      if (controller.signal.aborted) return
      setHolidayFeed({
        holidays: results.flatMap(({ result }) => result?.holidays || []),
        loading: false,
        unavailable: results.filter(({ result }) => !result).map(({ monthKey }) => monthKey),
        stale: results.filter(({ result }) => result?.stale).map(({ monthKey }) => monthKey),
      })
    })
    return () => controller.abort()
  }, [nepaliMonthSignature])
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
  const selectedNepaliDate = new NepaliDate(new Date(`${day}T12:00:00`)).format('ddd, DD MMMM YYYY', 'np')
  const byTime = (a, b) => (a.time || '').localeCompare(b.time || '')
  const fields = [
    { name: 'title', label: 'Activity', required: true },
    { name: 'date', label: 'Date', type: 'date', required: true, initial: day, todayButton: true },
    { ...time, label: 'Start time' },
    { name: 'end', label: 'End time', type: 'time' },
    { name: 'category', label: 'Category', options: ['Test', 'Exam', 'Event', 'Holiday', 'Study', 'Learning', 'Personal'], initial: 'Event' },
    remind,
  ]
  const entries = (date) => [
    ...tasks.filter((task) => task.date === date).map((task) => ({
      id: `task-${task.id}`, title: task.title, time: task.time, end: task.end, category: 'Task', done: !!task.done,
    })),
    ...assignments.filter((assignment) => assignment.due === date && !isAssignmentComplete(assignment.status)).map((assignment) => ({
      id: `assignment-${assignment.id}`, title: assignment.subject || assignment.title, time: assignment.time,
      end: assignment.end, category: 'Deadline', done: false,
    })),
    ...items.filter((item) => item.date === date).map((item) => ({
      id: item.id, title: item.title, time: item.time, end: item.end, category: item.category || 'Event', done: !!item.done,
    })),
    ...holidayFeed.holidays.filter((holiday) => holiday.date === date).map((holiday) => ({
      ...holiday, category: 'Unofficial holiday', done: false,
    })),
  ].sort(byTime)
  const shownHolidays = holidayFeed.holidays.filter((holiday) => days.includes(holiday.date))

  return (
    <>
      <h1>Planner</h1>
      {holidayFeed.loading ? (
        <p className="muted" role="status">Loading unofficial holiday information…</p>
      ) : holidayFeed.unavailable.length ? (
        <p className="muted" role="status">Holiday information unavailable. Your own Holiday events are still shown.</p>
      ) : (
        <p className="muted" role="status">
          Unofficial holiday information{holidayFeed.stale.length ? ' · showing cached dates' : ''}
        </p>
      )}
      <div className="row">
        {['Day', 'Week', 'Month'].map((v) => (
          <button key={v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>{v}</button>
        ))}
        <button onClick={() => move(-1)}>Previous</button>
        <button onClick={() => setDay(toKey())}>Today</button>
        <button onClick={() => move(1)}>Next</button>
      </div>
      {view === 'Month' && <div className="calendar-weekdays">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((name) => <b key={name}>{name}</b>)}</div>}
      <div className={view === 'Day' ? '' : 'week' + (view === 'Month' ? ' month-grid' : '')}>
        {days.map((d) => (
          <div key={d} className={'card day calendar-day' + (d === toKey() ? ' today' : '') + (view === 'Month' && d.slice(0, 7) !== day.slice(0, 7) ? ' outside-month' : '')}
            onClick={() => { setDay(d); setView('Day') }}>
            <b>{view === 'Month' ? fromKey(d).getDate() : pretty(d)}</b>
            {view === 'Month' ? (
              <>
                <small className="nepali-day" lang="ne">{new NepaliDate(new Date(`${d}T12:00:00`)).getDate()}</small>
                {!!entries(d).length && <span className="calendar-day-count">{entries(d).length}</span>}
              </>
            ) : entries(d).map((i) => (
              <p key={i.id}><small className={i.done ? 'done' : ''}>{formatTime(i.time)} {i.title} <span className="tag">{i.category}</span></small></p>
            ))}
          </div>
        ))}
      </div>
      <h2>{view === 'Month' ? fromKey(day).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : view === 'Week' ? 'This week' : pretty(day)}</h2>
      <p className="muted" lang="ne">{selectedNepaliDate}</p>
      {days.map((date) => {
        const dueAssignments = assignments.filter((assignment) =>
          assignment.due === date && !isAssignmentComplete(assignment.status)).sort(byTime)
        if (!dueAssignments.length) return null
        return <section className="card" key={`deadlines-${date}`}>
          <h3>{pretty(date)} · Assignment deadlines</h3>
          {dueAssignments.map((entry) => <p key={entry.id}>
            {entry.time ? `${formatTime(entry.time)} · ` : ''}{entry.subject || entry.title} <span className="tag">Deadline</span>
          </p>)}
        </section>
      })}
      {shownHolidays.length > 0 && (
        <section className="card">
          <h3>Unofficial holiday information</h3>
          {shownHolidays.map((holiday) => (
            <p className="review-task-row" key={holiday.id}>
              <span className="grow">{pretty(holiday.date)} · {holiday.title}</span>
              <a href={`${NEPALI_HOLIDAY_SOURCE}/${new NepaliDate(new Date(`${holiday.date}T12:00:00`)).getYear()}/${new NepaliDate(new Date(`${holiday.date}T12:00:00`)).getMonth() + 1}.json`}
                target="_blank" rel="noreferrer">Source</a>
            </p>
          ))}
        </section>
      )}
      <h2>Tasks in this date range</h2>
      <CrudList key={`tasks-${day}-${view}`} fields={createTaskFields(day)} items={tasks} setItems={setTasks}
        filter={(task) => days.includes(task.date)}
        sort={(a, b) => a.date.localeCompare(b.date) || byTime(a, b)}
        empty="No tasks in this date range." addLabel="Add task" remindOn="date" extra={{ done: false }}
        render={(task, update) => (
          <label className="check">
            <input type="checkbox" checked={Boolean(task.done)}
              aria-label={`Complete ${task.title}`}
              onChange={() => update(task.id, { done: !task.done, doneOn: task.done ? null : toKey() })} />
            <span>
              <b className={task.done ? 'done' : ''}>{task.title}</b><br />
              <small className="muted">{pretty(task.date)} {formatTime(task.time)}
                {task.time && task.end ? '–' : ''}{formatTime(task.end)} {task.remind === 'Yes' && <Icon name="bell" size={13} />}</small>
              {task.description && <><br /><small>{task.description}</small></>}
            </span>
          </label>
        )} />
      <CrudList key={day + view} fields={fields} items={items} setItems={setItems}
        filter={(i) => days.includes(i.date)}
        sort={(a, b) => a.date.localeCompare(b.date) || byTime(a, b)}
        empty="Nothing planned." addLabel="Add activity" remindOn="date"
        render={(i, update) => (
          <label className="check">
            <input type="checkbox" checked={!!i.done} onChange={() => update(i.id, { done: !i.done })} />
            <span>
              <b className={i.done ? 'done' : ''}>{i.title}</b><br />
              <small className="muted">{pretty(i.date)} {formatTime(i.time)}{i.time && i.end ? '–' : ''}{formatTime(i.end)} · {i.category}{i.remind === 'Yes' && <Icon name="bell" size={13} />}</small>
            </span>
          </label>
        )} />
    </>
  )
}
