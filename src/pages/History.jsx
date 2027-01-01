import { addDays, duration, formatTime, isAssignmentComplete, pretty, toKey, weekStart } from '../lib/date'

const total = (list) => list.reduce((sum, s) => sum + s.seconds, 0)

const REVIEW_TABS = ['Overview', 'Time', 'Tasks', 'Subjects', 'Insights']
const REVIEW_PAGES = {
  Overview: 'ReviewOverview',
  Time: 'ReviewTime',
  Tasks: 'ReviewTasks',
  Subjects: 'ReviewSubjects',
  Insights: 'ReviewInsights',
}

export default function History({
  timer, go, activeTab = 'Overview', todos = [], assignments = [], subjects = [], topics = [],
}) {
  const { sessions } = timer
  const today = toKey()
  const week = [6, 5, 4, 3, 2, 1, 0].map((n) => {
    const day = addDays(today, -n)
    return [day, total(sessions.filter((s) => s.date === day))]
  })
  const most = Math.max(1, ...week.map(([, sec]) => sec))
  const bySubject = {}
  sessions.forEach((s) => {
    const key = s.subject || 'No subject'
    bySubject[key] = (bySubject[key] || 0) + s.seconds
  })
  const days = [...new Set(sessions.map((s) => s.date))].sort().reverse()
  const stats = [
    ['Today', total(sessions.filter((s) => s.date === today))],
    ['Yesterday', total(sessions.filter((s) => s.date === addDays(today, -1)))],
    ['This week', total(sessions.filter((s) => s.date >= weekStart(today)))],
    ['This month', total(sessions.filter((s) => s.date.startsWith(today.slice(0, 7))))],
    ['All time', total(sessions)],
  ]
  const taskRows = [
    ...todos.map((task) => ({
      id: `task-${task.id}`, title: task.title, date: task.date, time: task.time, end: task.end,
      done: Boolean(task.done), type: 'Task',
    })),
    ...assignments.map((assignment) => ({
      id: `assignment-${assignment.id}`, title: assignment.subject || assignment.title,
      date: assignment.due, time: assignment.time, end: assignment.end,
      done: isAssignmentComplete(assignment.status), type: 'Assignment',
    })),
    ...topics.map((topic) => ({
      id: `learning-${topic.id}`, title: topic.title || topic.topic || 'Untitled learning item',
      date: topic.date, time: topic.time, end: topic.end,
      done: topic.kind ? Boolean(topic.done) : topic.status === 'Completed',
      type: topic.kind || 'Topic', subjectId: topic.subjectId,
    })),
  ].sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.title.localeCompare(b.title))
  const completedTasks = taskRows.filter((task) => task.done).length
  const bySubjectRows = subjects.map((subject) => {
    const subjectSessions = sessions.filter((session) =>
      session.subjectId === subject.id || session.subject === subject.name)
    const subjectTopics = topics.filter((topic) => topic.subjectId === subject.id)
    const subjectAssignments = assignments.filter((assignment) =>
      assignment.subjectId === subject.id || assignment.subject === subject.name)
    return {
      ...subject,
      seconds: total(subjectSessions),
      completed: subjectTopics.filter((topic) =>
        topic.kind ? Boolean(topic.done) : topic.status === 'Completed').length +
        subjectAssignments.filter((assignment) => isAssignmentComplete(assignment.status)).length,
      count: subjectTopics.length + subjectAssignments.length,
    }
  })
  return (
    <>
      <h1>Review &amp; Analytics</h1>
      {go && (
        <div className="review-page-tabs" role="tablist" aria-label="Review sections">
          {REVIEW_TABS.map((tab) => (
            <button key={tab} type="button" role="tab" aria-selected={activeTab === tab}
              className={activeTab === tab ? 'active' : ''}
              onClick={() => go(REVIEW_PAGES[tab])}>{tab}</button>
          ))}
        </div>
      )}

      {(activeTab === 'Overview' || activeTab === 'Time') && (
        <>
          <div className="grid">
            {stats.map(([label, value]) => (
              <div className="card" key={label}><p className="muted">{label}</p><h2>{duration(value)}</h2></div>
            ))}
          </div>

          <h2>Last 7 days</h2>
          <div className="card bars">
            {week.map(([day, sec]) => (
              <div key={day}>
                <small>{sec ? duration(sec) : ''}</small>
                <i style={{ height: `${(sec / most) * 90}px` }} />
                <small className="muted">{pretty(day).split(/[, ]/)[0]}</small>
              </div>
            ))}
            {sessions.length === 0 && <p className="muted review-empty">No study sessions saved yet.</p>}
          </div>
        </>
      )}

      {(activeTab === 'Overview' || activeTab === 'Insights') && (
        <>
          <h2>By subject or task</h2>
          <div className="card">
            {Object.entries(bySubject).map(([name, sec]) => <p key={name}>{name}: <b>{duration(sec)}</b></p>)}
            {sessions.length === 0 && <p className="muted">No sessions yet. Start a focus session to see your insights.</p>}
          </div>
        </>
      )}

      {activeTab === 'Tasks' && (
        <>
          <div className="grid">
            <div className="card"><p className="muted">Saved items</p><h2>{taskRows.length || '—'}</h2></div>
            <div className="card"><p className="muted">Completed</p><h2>{taskRows.length ? completedTasks : '—'}</h2></div>
            <div className="card"><p className="muted">Completion</p><h2>{taskRows.length ? `${Math.round(completedTasks / taskRows.length * 100)}%` : '—'}</h2></div>
          </div>
          <h2>Tasks and learning</h2>
          <div className="card">
            {taskRows.length === 0 ? (
              <p className="muted">No saved tasks yet. Add learning items, assignments, or general tasks to see progress here.</p>
            ) : taskRows.map((task) => (
              <p className="review-task-row" key={task.id}>
                <span className={task.done ? 'done grow' : 'grow'}>{task.title}</span>
                <span className="tag">{task.type}</span>
                {task.date && <small className="muted">{pretty(task.date)} </small>}
                {task.time && <small className="muted">{formatTime(task.time)}{task.end ? `–${formatTime(task.end)}` : ''}</small>}
              </p>
            ))}
          </div>
        </>
      )}

      {activeTab === 'Subjects' && (
        <>
          <h2>By subject</h2>
          <div className="card">
            {bySubjectRows.length === 0 ? (
              <p className="muted">No saved subjects yet. Add a subject in My Learning to see its focus time and task progress.</p>
            ) : bySubjectRows.map((subject) => (
              <div className="review-subject-row" key={subject.id}>
                <b>{subject.name}</b>
                <span>{duration(subject.seconds)} focused</span>
                <span>{subject.count ? `${subject.completed}/${subject.count} items complete` : 'No saved tasks yet'}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {(activeTab === 'Time' || activeTab === 'Insights') && (
        <>
          <h2>By day</h2>
          {days.length === 0 && <div className="card muted">No saved sessions to show.</div>}
          {days.map((day) => {
            const list = sessions.filter((s) => s.date === day)
            return (
              <details className="card" key={day}>
                <summary>{pretty(day)}: {duration(total(list))}</summary>
                {list.map((session) => (
                  <p className="row" key={session.id}>
                    <span className="grow">{session.subject || 'No subject'}, {duration(session.seconds)}</span>
                    <button onClick={() => timer.remove(session.id)}>Delete</button>
                  </p>
                ))}
              </details>
            )
          })}
        </>
      )}
    </>
  )
}
