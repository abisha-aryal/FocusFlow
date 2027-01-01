import { useState } from 'react'
import NepaliDate from 'nepali-date-converter'
import Icon from '../components/Icon'
import { addDays, formatTime, isAssignmentComplete, pretty, toKey } from '../lib/date'
import { read } from '../lib/storage'
import { applySchedulePlacements, buildDailySchedule } from '../lib/schedule'

const weekOf = (key) => {
  const monday = addDays(key, -((new Date(`${key}T00:00:00`).getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index))
}

const minutesOf = (time) => {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(time || '')
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}

const doneTopic = (topic) => topic.kind ? Boolean(topic.done) : topic.status === 'Completed'
const formatDuration = (seconds) =>
  `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`

export default function Dashboard({
  go, timer, assignments, setAssignments, events, todos, setTodos, topics, setTopics,
  preferences, openDay,
}) {
  const user = read('user', null)
  const timezone = preferences.timezone || 'Asia/Kathmandu'
  const dateOptions = timezone === 'system' ? {} : { timeZone: timezone }
  const now = new Date()
  const today = toKey(now, timezone)
  const [calendarDay, setCalendarDay] = useState(today)
  const calendarDate = new Date(`${calendarDay}T12:00:00`)
  const englishCalendarDate = calendarDate.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
  const nepaliCalendarDate = new NepaliDate(calendarDate).format('ddd, DD MMMM YYYY', 'np')
  const name = user?.name?.split(' ')[0] || 'Student'
  const hour = Number(new Intl.DateTimeFormat('en', {
    hour: 'numeric',
    hourCycle: 'h23',
    ...dateOptions,
  }).format(now))
  const greeting = hour < 12 ? 'Good Morning' : hour < 18 ? 'Good Afternoon' : 'Good Evening'
  const currentTime = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    ...dateOptions,
  }).format(now)
  const currentMinutes = minutesOf(currentTime)
  const completedTodos = todos.filter((task) => task.done).length
  const todoCount = todos.length
  const goalPercent = todoCount ? Math.round(completedTodos / todoCount * 100) : 0
  const todaySeconds = timer.sessions
    .filter((session) => session.date === today)
    .reduce((sum, session) => sum + session.seconds, 0)
  const streak = (() => {
    let count = 0
    let day = today
    while (timer.sessions.some((session) => session.date === day && session.seconds >= 60)) {
      count += 1
      day = addDays(day, -1)
    }
    return count
  })()
  const dailyPlan = buildDailySchedule({
    date: today,
    currentTime,
    preferences,
    tasks: todos,
    topics,
    assignments,
    events: events.filter((event) => event.category !== 'Holiday'),
  })
  const schedule = [
    ...assignments.flatMap((assignment) => [
      ...(assignment.workDate === today ? [{
        key: `assignment-work/${assignment.id}`,
        collection: 'assignments',
        id: assignment.id,
        title: assignment.subject || assignment.title || 'Assignment work',
        category: 'Planned work',
        time: assignment.workTime || '',
        end: assignment.workEnd || '',
        done: isAssignmentComplete(assignment.status),
      }] : []),
      ...(assignment.due === today ? [{
        key: `assignment-deadline/${assignment.id}`,
        collection: 'assignments',
        id: assignment.id,
        title: assignment.subject || assignment.title || 'Assignment deadline',
        category: 'Deadline',
        time: assignment.time || '',
        done: isAssignmentComplete(assignment.status),
        deadline: true,
      }] : []),
    ]),
    ...topics.filter((topic) => topic.date === today).map((topic) => ({
      key: `topics/${topic.id}`,
      collection: 'topics',
      id: topic.id,
      title: topic.title || topic.topic || 'Learning topic',
      category: 'Learning',
      time: topic.time || '',
      end: topic.end || '',
      done: doneTopic(topic),
    })),
    ...events.filter((event) => event.date === today && event.category !== 'Holiday').map((event) => ({
      key: `events/${event.id}`,
      collection: 'events',
      id: event.id,
      title: event.title || 'Calendar event',
      category: event.category || 'Event',
      time: event.time || '',
      end: event.end || '',
      done: Boolean(event.done),
    })),
    ...todos.filter((task) => !task.done).map((task) => ({
      key: `todos/${task.id}`,
      collection: 'todos',
      id: task.id,
      title: task.title || 'To-do',
      category: 'To-do',
      time: task.time || '',
      end: task.end || '',
      done: false,
    })),
  ].sort((a, b) => {
    const first = minutesOf(a.time)
    const second = minutesOf(b.time)
    if (first === null || second === null) return first === second ? 0 : first === null ? 1 : -1
    return first - second
  })
  const upcomingSchedule = schedule.filter((item) => !item.done)
  const nextSchedule = upcomingSchedule.find((item) => {
    const start = minutesOf(item.time)
    const end = minutesOf(item.end)
    return start === null || start >= currentMinutes || (end !== null && end >= currentMinutes)
  })
  const nextStart = minutesOf(nextSchedule?.time)
  const nextEnd = minutesOf(nextSchedule?.end)
  const nextIsNow = nextStart !== null && nextStart <= currentMinutes && nextEnd !== null && nextEnd >= currentMinutes
  const calendarItems = [
    ...todos.filter((item) => item.date === calendarDay),
    ...topics.filter((item) => item.date === calendarDay),
    ...events.filter((item) => item.date === calendarDay && item.category !== 'Holiday'),
    ...assignments.filter((item) => item.due === calendarDay && !isAssignmentComplete(item.status)),
    ...assignments.filter((item) => item.workDate === calendarDay && !isAssignmentComplete(item.status)),
  ]
  const weekKeys = weekOf(today)
  const weekSeconds = timer.sessions
    .filter((session) => session.date >= weekKeys[0] && session.date <= weekKeys[6])
    .reduce((sum, session) => sum + session.seconds, 0)
  const secondsByDay = weekKeys.map((day) =>
    timer.sessions.filter((session) => session.date === day)
      .reduce((sum, session) => sum + session.seconds, 0))
  const maxDaySeconds = Math.max(1, ...secondsByDay)
  const completedTasks = todos.filter((task) => task.done).length
  const completionRate = todos.length ? Math.round(completedTasks / todos.length * 100) : 0
  const nextTask = todos.find((task) => !task.done)
  const focusSubject = timer.subject || nextTask?.title || ''
  const localToday = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...dateOptions,
  })
  const startFocus = () => {
    if (!timer.started && focusSubject) timer.setSubject(focusSubject)
    if (!timer.running) timer.start()
    go('Focus')
  }
  const toggle = (id) => setTodos((all) =>
    all.map((task) => task.id === id
      ? { ...task, done: !task.done, doneOn: task.done ? null : today }
      : task))
  const toggleScheduleItem = (item) => {
    if (item.collection === 'todos') {
      toggle(item.id)
    } else if (item.collection === 'topics') {
      setTopics((all) => all.map((topic) => topic.id !== item.id ? topic : topic.kind
        ? { ...topic, done: !topic.done, doneOn: topic.done ? null : today }
        : { ...topic, status: doneTopic(topic) ? 'Pending' : 'Completed' }))
    } else if (item.collection === 'assignments' && !item.deadline) {
      setAssignments((all) => all.map((assignment) => assignment.id === item.id
        ? { ...assignment, status: isAssignmentComplete(assignment.status) ? 'In Progress' : 'Completed' }
        : assignment))
    }
  }
  const rearrange = () => {
    const updated = applySchedulePlacements(dailyPlan, { tasks: todos, topics, assignments })
    setTodos(updated.tasks)
    setTopics(updated.topics)
    setAssignments(updated.assignments)
  }
  const canComplete = (item) => ['todos', 'topics'].includes(item.collection) ||
    (item.collection === 'assignments' && !item.deadline)
  const openAnalytics = (tab) => go(tab === 'Overview' ? 'ReviewOverview'
    : tab === 'Time' ? 'ReviewTime'
      : tab === 'Tasks' ? 'ReviewTasks'
        : tab === 'Subjects' ? 'ReviewSubjects'
          : 'ReviewInsights')

  return (
    <div className="dashboard-page">
      <header className="hello dashboard-header">
        <div>
          <h1>{greeting}, {name}!</h1>
        </div>
        <span className="date-chip">
          <Icon name="calendar" size={18} />
          {localToday}
        </span>
        <button className="avatar" onClick={() => go('Settings')} aria-label="Open profile settings">
          {name[0]}
        </button>
      </header>

      <section className="dashboard-overview">
        <div className="stat-grid">
          <article className="stat-card goal-card">
            <div className="goal-ring" aria-label={todoCount ? `To-do progress ${goalPercent}%` : 'No to-dos yet'}>
              <svg viewBox="0 0 80 80" aria-hidden="true">
                <circle className="goal-track" cx="40" cy="40" r="34" pathLength="100" />
                <circle className="goal-progress" cx="40" cy="40" r="34" pathLength="100"
                  strokeDasharray={`${goalPercent} 100`} />
              </svg>
              <span className="goal-ring-label">
                <b>{todoCount ? `${goalPercent}%` : '—'}</b>
                <small>{todoCount ? 'To-Do Progress' : 'No to-dos yet'}</small>
              </span>
            </div>
          </article>
          <article className="stat-card">
            <div className="stat-icon"><Icon name="clock" /></div>
            <div><strong>{todaySeconds ? formatDuration(todaySeconds) : '0m'}</strong><small>Study Time</small></div>
          </article>
          <article className="stat-card">
            <div className="stat-icon"><Icon name="check" /></div>
            <div><strong>{todoCount ? `${completedTodos} / ${todoCount}` : '—'}</strong><small>Tasks Done</small></div>
          </article>
          <article className="stat-card">
            <div className="stat-icon"><Icon name="fire" /></div>
            <div><strong>{streak} days</strong><small>Study Streak</small></div>
          </article>
        </div>

        <article className="card calendar-widget">
          <div className="calendar-widget-head">
            <h2>Nepali &amp; English Calendar</h2>
            <div className="calendar-controls">
              <button aria-label="Previous day" onClick={() => setCalendarDay((day) => addDays(day, -1))}>
                <Icon name="chevronLeft" size={16} />
              </button>
              <button aria-label="Next day" onClick={() => setCalendarDay((day) => addDays(day, 1))}>
                <Icon name="chevronRight" size={16} />
              </button>
            </div>
          </div>
          <div className="calendar-date" role="status" aria-label="Calendar date">
            <strong>{englishCalendarDate}</strong>
            <b lang="ne">{nepaliCalendarDate}</b>
          </div>
          <div className="calendar-widget-foot">
            <button className="calendar-summary" onClick={() => openDay(calendarDay)}>
              <Icon name="calendar" size={14} />
              {calendarItems.length ? `${calendarItems.length} scheduled` : 'No events scheduled'}
            </button>
            {calendarDay !== today && <button className="link" onClick={() => setCalendarDay(today)}>Today</button>}
          </div>
        </article>
      </section>

      <article className="card mobile-now-next">
        <div className="now-next-heading">
          <Icon name="clock" size={17} />
          <strong>{nextSchedule ? (nextIsNow ? 'Now' : 'Next') : 'Now / Next'}</strong>
        </div>
        {timer.running ? (
          <div className="now-next-content">
            <div><b>{timer.subject || 'Focus session'}</b><small>Focus session in progress</small></div>
          </div>
        ) : nextSchedule ? (
          <div className="now-next-content">
            <div>
              <b>{nextSchedule.title}</b>
              <small>
                {formatTime(nextSchedule.time)}
                {nextSchedule.end ? ` – ${formatTime(nextSchedule.end)}` : ''}
                {nextSchedule.category ? ` · ${nextSchedule.category}` : ''}
              </small>
            </div>
          </div>
        ) : (
          <p className="muted now-next-empty">Nothing else scheduled today.</p>
        )}
        <button className="primary now-next-button" onClick={startFocus}>
          <Icon name="play" size={16} />
          {timer.running ? 'Open Focus' : timer.started ? 'Resume Focus' : 'Start Focus'}
        </button>
      </article>

      <section className="dashboard-grid">
        <article className="card schedule-card">
          <div className="card-head">
            <h3><Icon name="calendar" /> Today's Schedule</h3>
            <div className="schedule-actions">
              <button className="link" onClick={rearrange}>Rearrange</button>
              <button className="link" onClick={() => go('Schedule')}>View Planner <Icon name="chevronRight" size={15} /></button>
            </div>
          </div>
          {schedule.length === 0 ? (
            <p className="muted empty">Nothing to show today. Plan learning or assignment work, add an event, or create a To-Do.</p>
          ) : schedule.map((item) => (
            <div className={`schedule-line${item.done ? ' done' : ''}`} key={item.key}>
              <span className="schedule-dot" aria-hidden="true" />
              <span className="schedule-time">
                {item.allDay ? 'All day' : formatTime(item.time) || 'Any time'}
                {!item.allDay && item.end ? ` – ${formatTime(item.end)}` : ''}
              </span>
              <span className="schedule-title">
                <b>{item.title}</b><small className="schedule-category">{item.category}</small>
              </span>
              <input
                aria-label={canComplete(item) ? `Complete ${item.title}` : `${item.title} is not a task`}
                type="checkbox"
                disabled={!canComplete(item)}
                checked={Boolean(item.done)}
                onChange={() => toggleScheduleItem(item)}
              />
            </div>
          ))}
          {dailyPlan.unscheduled.length > 0 && (
            <div className="schedule-unscheduled" role="status">
              <strong>Not placed in today's free time:</strong>
              <span>{dailyPlan.unscheduled.map((item) => item.title).join(', ')}</span>
            </div>
          )}
        </article>

        <article className="card quick-card">
          <div className="card-head"><h3><Icon name="bolt" /> Quick Actions</h3></div>
          <div className="quick-grid">
            <button onClick={() => go('Tasks')}><Icon name="tasks" /><span>Add Task</span></button>
            <button onClick={() => go('Schedule')}><Icon name="calendar" /><span>Plan Schedule</span></button>
            <button onClick={startFocus}><Icon name="play" /><span>Start Focus Session</span></button>
            <button onClick={() => go('ReviewOverview')}><Icon name="chart" /><span>View Progress</span></button>
          </div>
        </article>

        <article className="card analytics-card">
          <div className="card-head">
            <h3><Icon name="chart" /> Review &amp; Analytics</h3>
            <button className="link" onClick={() => go('ReviewOverview')}>View Details <Icon name="chevronRight" size={15} /></button>
          </div>
          <div className="analytics-tabs" role="tablist" aria-label="Review sections">
            {['Overview', 'Time', 'Tasks', 'Subjects', 'Insights'].map((tab) => (
              <button key={tab} type="button" role="tab"
                aria-selected={tab === 'Overview'}
                className={tab === 'Overview' ? 'active' : ''}
                onClick={() => openAnalytics(tab)}>{tab}</button>
            ))}
          </div>
          <div className="analytics-body">
            <div className="activity-chart">
              <strong>Study Hours This Week</strong>
              {weekSeconds ? (
                <>
                  <svg className="weekly-chart" viewBox="0 0 280 108" role="img" aria-label="Daily study time this week">
                    {[20, 46, 72, 98].map((y) => (
                      <line className="chart-grid-line" key={y} x1="12" y1={y} x2="268" y2={y} />
                    ))}
                    <polyline className="chart-line" points={secondsByDay.map((seconds, index) => {
                      const x = 18 + index * (244 / 6)
                      const y = 88 - seconds / maxDaySeconds * 66
                      return `${x},${y}`
                    }).join(' ')} />
                    {secondsByDay.map((seconds, index) => {
                      const x = 18 + index * (244 / 6)
                      const y = 88 - seconds / maxDaySeconds * 66
                      return <circle className="chart-point" key={weekKeys[index]} cx={x} cy={y} r="3.5" />
                    })}
                  </svg>
                  <div className="chart-days">
                    {weekKeys.map((day) => <small key={day}>{pretty(day).slice(0, 3)}</small>)}
                  </div>
                </>
              ) : <p className="muted chart-empty">No study sessions saved this week.</p>}
            </div>
            <div className="analytics-numbers">
              <span>This Week<strong>{weekSeconds ? formatDuration(weekSeconds) : '—'}</strong></span>
              <span>Completion Rate<strong>{todos.length ? `${completionRate}%` : '—'}</strong>
                {!todos.length && <small>No saved tasks yet</small>}
              </span>
            </div>
          </div>
        </article>
      </section>
    </div>
  )
}
