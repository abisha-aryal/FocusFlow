// Puts a reminder in the phone's own Calendar, so it rings even when FocusFlow is closed
import { newId } from './storage'

const stamp = (date, time) => `${date.replaceAll('-', '')}T${time.replace(':', '')}00`
const clean = (text) => String(text).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, '\\$&')

export function addToCalendar(title, date, time, end) {
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FocusFlow//EN', 'BEGIN:VEVENT',
    `UID:${newId()}@focusflow`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART:${stamp(date, time)}`,
    `DTEND:${stamp(date, end && end > time ? end : time)}`,
    `SUMMARY:${clean(title)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', `DESCRIPTION:${clean(title)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n')
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: 'reminder.ics' })
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
