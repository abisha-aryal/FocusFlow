export function timezoneOffsetMinutes(timezone, instant = new Date()) {
  if (!timezone || timezone === 'system') return -instant.getTimezoneOffset()
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant)
  const value = (type) => Number(parts.find((part) => part.type === type)?.value)
  const represented = Date.UTC(
    value('year'), value('month') - 1, value('day'),
    value('hour'), value('minute'), value('second'),
  )
  return Math.round((represented - instant.getTime()) / 60000)
}

export function zonedTimeToInstant(date, time, timezone = 'Asia/Kathmandu') {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '')
  const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time || '')
  if (!dateMatch || !timeMatch) throw new RangeError('A valid date and 24-hour time are required.')
  const [, year, month, day] = dateMatch
  const [, hour, minute] = timeMatch
  const wallClock = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute))
  const calendarDate = new Date(wallClock)
  if (calendarDate.getUTCFullYear() !== Number(year) || calendarDate.getUTCMonth() + 1 !== Number(month) ||
    calendarDate.getUTCDate() !== Number(day)) {
    throw new RangeError('A valid date and 24-hour time are required.')
  }
  let instant = wallClock
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const offset = timezoneOffsetMinutes(timezone, new Date(instant))
    const adjusted = wallClock - offset * 60000
    if (adjusted === instant) return instant
    instant = adjusted
  }
  return instant
}
