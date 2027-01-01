const DEFAULT_SCHEDULE = {
  schoolDays: [1, 2, 3, 4, 5],
  schoolStart: '16:00',
  schoolEnd: '21:00',
  holidayStart: '08:00',
  holidayEnd: '20:00',
  studyMinutes: 25,
  breakMinutes: 5,
  assignmentHorizonDays: 3,
}

const minuteOf = (value) => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value || '')
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}
const clockOf = (minute) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
const addDays = (date, amount) => {
  const value = new Date(`${date}T12:00:00Z`)
  value.setUTCDate(value.getUTCDate() + amount)
  return value.toISOString().slice(0, 10)
}
const dayOfWeek = (date, timezone) => {
  const options = { weekday: 'short' }
  if (timezone && timezone !== 'system') options.timeZone = timezone
  const day = new Intl.DateTimeFormat('en-US', options).format(new Date(`${date}T12:00:00Z`))
  return { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[day]
}
const currentClock = (timezone, now) => {
  const options = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
  if (timezone && timezone !== 'system') options.timeZone = timezone
  return new Intl.DateTimeFormat('en-GB', options).format(now)
}
const topicDone = (topic) => topic.kind ? Boolean(topic.done) : topic.status === 'Completed'
const assignmentDone = (assignment) => ['Done', 'Submitted', 'Completed'].includes(assignment.status)

function reserveEnd(item, start, defaultDuration) {
  const end = minuteOf(item.end)
  return end !== null && end > start ? end : Math.min(1440, start + defaultDuration)
}

function findSlot(occupied, startAt, duration, endAt) {
  let start = startAt
  for (const block of [...occupied].sort((a, b) => a.start - b.start)) {
    if (start + duration <= block.start) return start + duration <= endAt ? start : null
    if (start < block.end) start = block.end
  }
  return start + duration <= endAt ? start : null
}

export function buildDailySchedule({
  date, tasks = [], topics = [], assignments = [], events = [], holidays = [],
  preferences = {}, now = new Date(), currentTime,
}) {
  const settings = { ...DEFAULT_SCHEDULE, ...preferences.schedule }
  const timezone = preferences.timezone || 'Asia/Kathmandu'
  const schoolDays = Array.isArray(settings.schoolDays) ? settings.schoolDays : DEFAULT_SCHEDULE.schoolDays
  const officialHoliday = holidays.some((holiday) => holiday.date === date)
  const userHoliday = events.some((event) => event.date === date && event.category === 'Holiday')
  const holidayHours = officialHoliday || userHoliday || !schoolDays.includes(dayOfWeek(date, timezone))
  const windowStart = minuteOf(holidayHours ? settings.holidayStart : settings.schoolStart)
  const windowEnd = minuteOf(holidayHours ? settings.holidayEnd : settings.schoolEnd)
  const studyMinutes = Number.isInteger(settings.studyMinutes) ? settings.studyMinutes : DEFAULT_SCHEDULE.studyMinutes
  const breakMinutes = Number.isInteger(settings.breakMinutes) ? settings.breakMinutes : DEFAULT_SCHEDULE.breakMinutes
  const horizon = Number.isInteger(settings.assignmentHorizonDays)
    ? settings.assignmentHorizonDays : DEFAULT_SCHEDULE.assignmentHorizonDays
  const nowMinute = minuteOf(currentTime || currentClock(timezone, now)) ?? windowStart
  const placementStart = Math.max(windowStart, nowMinute)
  const deadline = addDays(date, horizon)
  const items = []
  const flexible = []
  const occupied = []
  const unscheduled = []

  const addFixed = (item, start, end, reserve = true) => {
    const fixed = { ...item, time: start === null ? '' : clockOf(start), end: end === null ? '' : clockOf(end), fixed: true }
    items.push(fixed)
    if (reserve && start !== null && end !== null && end > placementStart && start < windowEnd) {
      occupied.push({ start: Math.max(start, placementStart), end: Math.min(end, windowEnd) })
    }
  }
  const addCandidate = (item) => flexible.push(item)
  const qualifiesToday = (itemDate) => Boolean(itemDate && itemDate <= date)

  for (const task of tasks) {
    const complete = Boolean(task.done)
    const isToday = task.date === date || task.doneOn === date
    if (complete ? !isToday : !qualifiesToday(task.date)) continue
    const fixedStart = task.date === date && task.autoScheduled !== true ? minuteOf(task.time) : null
    const source = {
      key: `todos/${task.id}`, collection: 'todos', id: task.id, title: task.title || 'Untitled task',
      category: task.list === 'Consider' ? 'Other task' : 'Study',
      done: complete, editable: true, sourceDate: task.date,
    }
    if (fixedStart !== null) {
      addFixed(source, fixedStart, reserveEnd(task, fixedStart, studyMinutes))
    } else if (!complete) {
      addCandidate({ ...source, autoScheduled: task.autoScheduled === true, placement: 'todo' })
    } else {
      addFixed(source, null, null, false)
    }
  }

  const children = new Set(topics.map((topic) => topic.parentId).filter(Boolean))
  for (const topic of topics) {
    const complete = topicDone(topic)
    const isToday = topic.date === date
    if (complete ? !isToday : !qualifiesToday(topic.date)) continue
    const fixedStart = topic.date === date && topic.autoScheduled !== true ? minuteOf(topic.time) : null
    const source = {
      key: `topics/${topic.id}`, collection: 'topics', id: topic.id,
      title: topic.title || topic.topic || 'Untitled learning item',
      category: children.has(topic.id) ? 'Learning' : 'My Learning',
      done: complete, editable: true, sourceDate: topic.date,
    }
    if (fixedStart !== null) {
      addFixed(source, fixedStart, reserveEnd(topic, fixedStart, studyMinutes))
    } else if (!complete) {
      addCandidate({ ...source, autoScheduled: topic.autoScheduled === true, placement: 'topic' })
    } else {
      addFixed(source, null, null, false)
    }
  }

  const assignmentEnd = addDays(date, horizon)
  for (const assignment of assignments) {
    if (assignmentDone(assignment) || !assignment.due || assignment.due > assignmentEnd) continue
    if (assignment.due === date) {
      const dueAt = minuteOf(assignment.time)
      const deadlineItem = {
        key: `assignment-deadline/${assignment.id}`, collection: 'assignments', id: assignment.id,
        title: assignment.subject || assignment.title || 'Assignment deadline',
        category: 'Deadline', done: false, editable: true, sourceDate: assignment.due,
        deadline: true, allDay: dueAt === null,
      }
      addFixed(deadlineItem, dueAt, dueAt === null ? null : Math.min(1440, dueAt + 1), dueAt !== null)
    }
    if (assignment.workDate && assignment.workDate > date) continue
    const workIsToday = !assignment.workDate || assignment.workDate === date
    const fixedStart = workIsToday && assignment.autoScheduled !== true
      ? minuteOf(assignment.workTime) : null
    const workItem = {
      key: `assignment-work/${assignment.id}`, collection: 'assignments', id: assignment.id,
      title: assignment.subject || assignment.title || 'Assignment work',
      category: 'Urgent assignment', priority: assignment.priority, done: false, editable: true,
      sourceDate: assignment.workDate, deadline: assignment.due,
    }
    if (fixedStart !== null) {
      addFixed(workItem, fixedStart, reserveEnd({ end: assignment.workEnd }, fixedStart, studyMinutes))
    } else {
      addCandidate({ ...workItem, autoScheduled: assignment.autoScheduled === true, placement: 'assignment' })
    }
  }

  for (const event of events.filter((item) => item.date === date)) {
    const fixedStart = minuteOf(event.time)
    const allDay = fixedStart === null
    const eventItem = {
      key: `events/${event.id}`, collection: 'events', id: event.id, title: event.title || 'Calendar event',
      category: event.category || 'Event', done: Boolean(event.done), editable: true, allDay,
      blocksDay: allDay && event.category !== 'Holiday',
      sourceDate: event.date,
    }
    if (fixedStart === null) addFixed(eventItem, null, null, false)
    else addFixed(eventItem, fixedStart, reserveEnd(event, fixedStart, studyMinutes))
  }

  const priority = (item) => item.category === 'Urgent assignment' ? 0
    : item.category === 'Other task' ? 2 : 1
  const priorityOf = (item) => ({ High: 0, Medium: 1, Low: 2 }[item.priority] ?? 1)
  flexible.sort((a, b) => priority(a) - priority(b) ||
    (a.deadline || '').localeCompare(b.deadline || '') ||
    priorityOf(a) - priorityOf(b) ||
    a.title.localeCompare(b.title))

  let previousEnd = null
  const placements = []
  const allDayBusy = items.some((item) => item.allDay && item.blocksDay)
  for (const item of flexible) {
    const duration = studyMinutes
    let startAt = Math.max(placementStart, previousEnd || placementStart)
    let breakStart = null
    if (previousEnd !== null && breakMinutes > 0) {
      const proposedBreakEnd = previousEnd + breakMinutes
      const breakFits = proposedBreakEnd <= windowEnd &&
        findSlot(occupied, previousEnd, breakMinutes, windowEnd) === previousEnd
      if (breakFits) {
        breakStart = previousEnd
        startAt = proposedBreakEnd
      } else {
        startAt = proposedBreakEnd
      }
    }
    const start = allDayBusy ? null : findSlot(occupied, startAt, duration, windowEnd)
    if (start === null) {
      unscheduled.push(item)
      continue
    }
    if (breakStart !== null) {
      const breakItem = {
        key: `break-${date}-${clockOf(breakStart)}`, title: 'Break',
        category: 'Break', time: clockOf(breakStart), end: clockOf(breakStart + breakMinutes),
        fixed: true, done: false, editable: false,
      }
      items.push(breakItem)
      occupied.push({ start: breakStart, end: breakStart + breakMinutes })
    }
    const end = start + duration
    const scheduled = { ...item, time: clockOf(start), end: clockOf(end), fixed: false, autoScheduled: true }
    items.push(scheduled)
    placements.push(scheduled)
    occupied.push({ start, end })
    previousEnd = end
  }

  items.sort((a, b) => {
    const first = minuteOf(a.time)
    const second = minuteOf(b.time)
    if (first === null || second === null) return first === second ? a.title.localeCompare(b.title) : first === null ? 1 : -1
    return first - second || a.title.localeCompare(b.title)
  })
  return { date, items, placements, unscheduled, holidayHours }
}

export function applySchedulePlacements({ date, placements, unscheduled }, { tasks, topics, assignments }) {
  const placed = new Map(placements.map((item) => [item.key, item]))
  const leftOut = new Map(unscheduled.map((item) => [item.key, item]))
  return {
    tasks: tasks.map((task) => {
      const key = `todos/${task.id}`
      const item = placed.get(key)
      if (item) return { ...task, date, time: item.time, end: item.end, autoScheduled: true }
      if (leftOut.has(key) && task.autoScheduled) return { ...task, date, time: '', end: '', autoScheduled: true }
      return task
    }),
    topics: topics.map((topic) => {
      const key = `topics/${topic.id}`
      const item = placed.get(key)
      if (item) return { ...topic, date, time: item.time, end: item.end, autoScheduled: true }
      if (leftOut.has(key) && topic.autoScheduled) return { ...topic, date, time: '', end: '', autoScheduled: true }
      return topic
    }),
    assignments: assignments.map((assignment) => {
      const key = `assignment-work/${assignment.id}`
      const item = placed.get(key)
      if (item) return { ...assignment, workDate: date, workTime: item.time, workEnd: item.end, autoScheduled: true }
      if (leftOut.has(key) && assignment.autoScheduled) {
        return { ...assignment, workDate: date, workTime: '', workEnd: '', autoScheduled: true }
      }
      return assignment
    }),
  }
}
