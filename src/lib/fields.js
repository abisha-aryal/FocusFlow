export const time = { name: 'time', label: 'Time', type: 'time' }
export const remind = { name: 'remind', label: 'Reminder', options: ['No', 'Yes'], initial: 'No' }

export const taskLists = [
  { value: 'Most important', label: 'Important' },
  { value: 'Consider', label: 'General' },
]

export const taskFields = (date, list = 'Most important') => [
  { name: 'title', label: 'Task', required: true },
  { name: 'description', label: 'Description', type: 'textarea' },
  { name: 'date', label: 'Date', type: 'date', required: true, initial: date, todayButton: true },
  { ...time, label: 'Start time' },
  { name: 'end', label: 'End time', type: 'time' },
  { ...remind, label: 'Remind me' },
  { name: 'list', label: 'List', options: taskLists, initial: list },
]
