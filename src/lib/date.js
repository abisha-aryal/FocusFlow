import { read } from './storage'

// Local dates as YYYY-MM-DD (toISOString would use UTC and be wrong in Nepal)
export const toKey = (d = new Date(), timezone = read('preferences', {}).timezone || 'Asia/Kathmandu') => {
  if (timezone !== 'system') {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(d)
    const part = (type) => parts.find((value) => value.type === type).value
    return `${part('year')}-${part('month')}-${part('day')}`
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const fromKey = (key) => new Date(key + 'T00:00:00')

export const addDays = (key, n) => {
  const d = fromKey(key)
  d.setDate(d.getDate() + n)
  return toKey(d)
}

export const weekStart = (key) => addDays(key, -fromKey(key).getDay()) // Sunday

export const pretty = (key) =>
  fromKey(key).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

export const formatTime = (value, format = read('preferences', {}).timeFormat || '12h') => {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value || '')
  if (!match) return value || ''
  const hour = Number(match[1])
  const minute = match[2]
  if (format === '24h') return `${String(hour).padStart(2, '0')}:${minute}`
  return `${hour % 12 || 12}:${minute} ${hour < 12 ? 'AM' : 'PM'}`
}

export const duration = (seconds) => {
  const m = Math.floor(seconds / 60)
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`
}

export const isAssignmentComplete = (status) =>
  ['Done', 'Submitted', 'Completed'].includes(status)
