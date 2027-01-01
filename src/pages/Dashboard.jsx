import { useEffect, useState } from 'react'
import NepaliDate from 'nepali-date-converter'
import Icon from '../components/Icon'
import { addDays, formatTime, isAssignmentComplete, pretty, toKey } from '../lib/date'
import { read } from '../lib/storage'
import { applySchedulePlacements, buildDailySchedule } from '../lib/schedule'
import { loadNepaliHolidayMonth } from '../lib/nepali-holidays'

const weekOf = (key) => {
  const monday = addDays(key, -((new Date(`${key}T00:00:00`).getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index))
}

const minutesOf = (time) => {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(time || '')
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}

const doneTopic = (topic) => topic.kind ? Boolean(topic.done) : topic.status === 'Completed'
const topicTitle = (topic) => topic.title || topic.topic || 'Untitled topic'
const formatDuration = (seconds) =>
  `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`

function topicDepth(topic, byId) {
  let depth = 0
  let parentId = topic.parentId
  const visited = new Set([topic.id])
  while (parentId && byId.has(parentId) && !visited.has(parentId)) {
    visited.add(parentId)
    depth += 1
    parentId = byId.get(parentId).parentId
  }
  return depth
}

export default function Dashboard({
  go, timer, assignments, setAssignments, events, todos, setTodos, subjects, topics, setTopics,
  preferences, openDay,
}) {
  const user = read('user', null)
  const timezone = preferences.timezone || 'Asia/Kathmandu'
  const dateOptions = timezone === 'system' ? {} : { timeZone: timezone }
  const now = new Date()
  const today = toKey(now, timezone)
  const [officialHolidays, setOfficialHolidays] = useState(() => {
    const cache = read('nepaliHolidayCache', {})
    return Object.values(cache).flatMap((entry) => Array.isArray(entry?.holidays) ? entry.holidays : [])
  })
  const [holidayUnavailable, setHolidayUnavailable] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    const nepaliDate = new NepaliDate(new Date(`${today}T12:00:00`))
    loadNepaliHolidayMonth(nepaliDate.getYear(), nepaliDate.getMonth() + 1, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        setOfficialHolidays(result.holidays)
        setHolidayUnavailable(false)
      })
      .catch(() => {
        if (!controller.signal.aborted) setHolidayUnavailable(true)
      })
    return () => controller.abort()
  }, [today])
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
  const tasks = todos
    .filter((task) => task.date === today || (task.date < today && (!task.done || task.doneOn === today)))
    .sort((a, b) => a.done - b.done || Number(a.list === 'Consider') - Number(b.list === 'Consider'))
  const todayTasks = tasks.filter((task) => task.date === today)
  const doneToday = todayTasks.filter((task) => task.done).length
  const todayGoal = todayTasks.length
  const goalPercent = todayGoal ? Math.round(doneToday / todayGoal * 100) : 0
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
    date: today, currentTime, preferences, tasks: todos, topics, assignments, events, holidays: officialHolidays,
  })
  const schedule = dailyPlan.items
  const upcomingSchedule = schedule.filter((item) =>
    !item.done && !(item.collection === 'events' && item.category === 'Holiday'))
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
    ...events.filter((item) => item.date === calendarDay),
    ...assignments.filter((item) => item.due === calendarDay && !isAssignmentComplete(item.status)),
  ]
  const learningTasks = todos.filter((task) => task.list !== 'Consider')
  const generalTasks = todos.filter((task) => task.list === 'Consider')
  const allStudyItems = topics.filter((topic) => topic.subjectId)
  const studyDone = allStudyItems.filter(doneTopic).length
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
  const nextTask = tasks.find((task) => !task.done)
  const focusSubject = timer.subject || nextTask?.title || ''
  const localToday = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...dateOptions,
  })
  const topicById = new Map(topics.map((topic) => [topic.id, topic]))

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
          <p className="muted">Let's make today productive.</p>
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
            <div className="goal-ring" aria-label={todayGoal ? `Today's goal ${goalPercent}%` : 'No tasks scheduled today'}>
              <svg viewBox="0 0 80 80" aria-hidden="true">
                <circle className="goal-track" cx="40" cy="40" r="34" pathLength="100" />
                <circle className="goal-progress" cx="40" cy="40" r="34" pathLength="100"
                  strokeDasharray={`${goalPercent} 100`} />
              </svg>
              <span className="goal-ring-label">
                <b>{todayGoal ? `${goalPercent}%` : '—'}</b>
                <small>{todayGoal ? "Today's Goal" : 'No tasks today'}</small>
              </span>
            </div>
          </article>
          <article className="stat-card">
            <div className="stat-icon"><Icon name="clock" /></div>
            <div><strong>{todaySeconds ? formatDuration(todaySeconds) : '0m'}</strong><small>Study Time</small></div>
          </article>
          <article className="stat-card">
            <div className="stat-icon"><Icon name="check" /></div>
            <div><strong>{todayGoal ? `${doneToday} / ${todayGoal}` : '—'}</strong><small>Tasks Done</small></div>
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
            {holidayUnavailable && <p className="muted schedule-holiday-status" role="status">
              Holiday information unavailable; using your configured weekday hours.
            </p>}
          </div>
          {schedule.length === 0 ? (
            <p className="muted empty">Nothing scheduled today. Add a task marked Today or an event in Planner.</p>
          ) : schedule.map((item) => (
            <div className={`schedule-line${item.done ? ' done' : ''}`} key={item.key}>
              <span className="schedule-dot" aria-hidden="true" />
              <span className="schedule-time">
                {item.allDay ? 'All day' : formatTime(item.time)}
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

        <article className="card tasks-card">
          <div className="card-head">
            <h3><Icon name="tasks" /> My Tasks</h3>
            <button className="link" onClick={() => go('Tasks')}>View All <Icon name="chevronRight" size={15} /></button>
          </div>

          <details className="task-group" open>
            <summary>
              <span className="task-group-title"><Icon name="folder" /> My Learning</span>
              <b>{studyDone + learningTasks.filter((task) => task.done).length}/{allStudyItems.length + learningTasks.length}</b>
            </summary>
            {subjects.length === 0 && learningTasks.length === 0 && (
              <p className="muted task-empty">No saved learning items yet.</p>
            )}
            {subjects.map((subject) => {
              const subjectTopics = topics.filter((topic) => topic.subjectId === subject.id)
              const subjectDone = subjectTopics.filter(doneTopic).length
              return (
                <details className="task-subject" key={subject.id}>
                  <summary>
                    <span className="task-folder-title"><Icon name="folder" /> {subject.name}</span>
                    <b>{subjectDone}/{subjectTopics.length}</b>
                  </summary>
                  {subjectTopics.length ? (
                    <div className="task-topic-list">
                      {subjectTopics.slice(0, 6).map((topic) => (
                        <div className="task-preview" key={topic.id}
                          style={{ '--topic-depth': Math.min(topicDepth(topic, topicById), 4) }}>
                          <span className={doneTopic(topic) ? 'task-preview-status completed' : 'task-preview-status'}>
                            {doneTopic(topic) && <Icon name="check" size={12} />}
                          </span>
                          <span className={doneTopic(topic) ? 'done' : ''}>{topicTitle(topic)}</span>
                        </div>
                      ))}
                      {subjectTopics.length > 6 && <small className="muted task-more">+{subjectTopics.length - 6} more</small>}
                    </div>
                  ) : <p className="muted task-empty">No saved topics yet.</p>}
                </details>
              )
            })}
            {learningTasks.slice(0, 4).map((task) => (
              <div className="task-preview" key={task.id}>
                <span className={task.done ? 'task-preview-status completed' : 'task-preview-status'}>
                  {task.done && <Icon name="check" size={12} />}
                </span>
                <span className={task.done ? 'done' : ''}>{task.title}</span>
              </div>
            ))}
          </details>

          <details className="task-group">
            <summary>
              <span className="task-group-title"><Icon name="folder" /> Assignments</span>
              <b>{assignments.filter((assignment) => isAssignmentComplete(assignment.status)).length}/{assignments.length}</b>
            </summary>
            {assignments.length ? assignments.slice(0, 4).map((assignment) => {
              const done = isAssignmentComplete(assignment.status)
              return (
                <div className="task-preview" key={assignment.id}>
                  <span className={done ? 'task-preview-status completed' : 'task-preview-status'}>
                    {done && <Icon name="check" size={12} />}
                  </span>
                  <span className={done ? 'done' : ''}>{assignment.subject || assignment.title}</span>
                </div>
              )
            }) : <p className="muted task-empty">No saved assignments yet.</p>}
          </details>

          <details className="task-group">
            <summary>
              <span className="task-group-title"><Icon name="folder" /> General Tasks</span>
              <b>{generalTasks.filter((task) => task.done).length}/{generalTasks.length}</b>
            </summary>
            {generalTasks.length ? generalTasks.slice(0, 4).map((task) => (
              <div className="task-preview" key={task.id}>
                <span className={task.done ? 'task-preview-status completed' : 'task-preview-status'}>
                  {task.done && <Icon name="check" size={12} />}
                </span>
                <span className={task.done ? 'done' : ''}>{task.title}</span>
              </div>
            )) : <p className="muted task-empty">No saved general tasks yet.</p>}
          </details>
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
