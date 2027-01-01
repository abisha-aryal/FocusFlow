import test from 'node:test'
import assert from 'node:assert/strict'
import { applySchedulePlacements, buildDailySchedule } from './schedule.js'

const preferences = {
  timezone: 'Asia/Kathmandu',
  schedule: {
    schoolDays: [1, 2, 3, 4, 5],
    schoolStart: '09:00',
    schoolEnd: '12:00',
    holidayStart: '08:00',
    holidayEnd: '11:00',
    studyMinutes: 30,
    breakMinutes: 5,
    assignmentHorizonDays: 3,
  },
}

test('orders urgent work, study, and general tasks around fixed events and inserts breaks', () => {
  const result = buildDailySchedule({
    date: '2027-01-04',
    currentTime: '09:00',
    preferences,
    assignments: [{
      id: 'assignment-1', title: 'Worksheet', subject: 'Math', due: '2027-01-06',
      priority: 'High', status: 'Pending',
    }],
    topics: [{ id: 'topic-1', title: 'Biology', date: '2027-01-04', status: 'Pending' }],
    tasks: [
      { id: 'fixed', title: 'Class', date: '2027-01-04', time: '09:30', end: '10:00' },
      { id: 'study', title: 'Read chapter', date: '2027-01-04' },
      { id: 'general', title: 'Dance', date: '2027-01-04', list: 'Consider' },
    ],
    events: [{ id: 'exam', title: 'Exam', category: 'Exam', date: '2027-01-04', time: '11:30', end: '12:00' }],
  })

  assert.equal(result.items.find((item) => item.key === 'assignment-work/assignment-1').time, '09:00')
  assert.equal(result.items.find((item) => item.key === 'todos/fixed').time, '09:30')
  assert.equal(result.items.find((item) => item.key === 'topics/topic-1').time, '10:00')
  assert.equal(result.items.find((item) => item.key === 'todos/study').time, '10:35')
  assert.deepEqual(result.items.filter((item) => item.category === 'Break').map((item) => item.time), ['10:30'])
  assert.deepEqual(result.unscheduled.map((item) => item.title), ['Dance'])
})

test('rearranging changes only generated placements, not fixed or completed items', () => {
  const tasks = [
    { id: 'fixed', title: 'Fixed', date: '2027-01-04', time: '10:00', end: '10:30' },
    { id: 'auto', title: 'Flexible', date: '2027-01-04', time: '11:00', end: '11:30', autoScheduled: true },
    { id: 'done', title: 'Finished', date: '2027-01-04', done: true, time: '09:00' },
  ]
  const plan = buildDailySchedule({ date: '2027-01-04', tasks, preferences, currentTime: '09:00' })
  const updated = applySchedulePlacements(plan, { tasks, topics: [], assignments: [] })

  assert.deepEqual(updated.tasks[0], tasks[0])
  assert.deepEqual(updated.tasks[2], tasks[2])
  assert.equal(updated.tasks[1].date, '2027-01-04')
  assert.equal(updated.tasks[1].autoScheduled, true)
  assert.notEqual(updated.tasks[1].time, '11:00')
})

test('uses holiday free hours and blocks unscheduled work for an all-day exam', () => {
  const result = buildDailySchedule({
    date: '2027-01-04',
    currentTime: '08:00',
    preferences,
    holidays: [{ date: '2027-01-04', title: 'Unofficial holiday' }],
    tasks: [{ id: 'task', title: 'Study', date: '2027-01-04' }],
    events: [{ id: 'exam', title: 'Exam day', category: 'Exam', date: '2027-01-04' }],
  })
  assert.equal(result.holidayHours, true)
  assert.equal(result.items.find((item) => item.key === 'events/exam').allDay, true)
  assert.deepEqual(result.unscheduled.map((item) => item.title), ['Study'])
})

test('manual all-day holidays change free hours without blocking study', () => {
  const result = buildDailySchedule({
    date: '2027-01-04',
    currentTime: '08:00',
    preferences,
    tasks: [{ id: 'task', title: 'Study', date: '2027-01-04' }],
    events: [{ id: 'holiday', title: 'School holiday', category: 'Holiday', date: '2027-01-04' }],
  })
  assert.equal(result.holidayHours, true)
  assert.equal(result.items.find((item) => item.key === 'events/holiday').allDay, true)
  assert.equal(result.items.find((item) => item.key === 'todos/task').time, '08:00')
  assert.deepEqual(result.unscheduled, [])
})
