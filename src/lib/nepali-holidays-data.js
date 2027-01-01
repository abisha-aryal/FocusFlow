import NepaliDate from 'nepali-date-converter'

const DEVANAGARI_DIGITS = '०१२३४५६७८९'

const nepaliNumber = (value) => {
  const ascii = String(value || '').replace(/[०-९]/g, (digit) => String(DEVANAGARI_DIGITS.indexOf(digit)))
  return /^\d+$/.test(ascii) ? Number(ascii) : null
}

const gregorianKey = (date) => {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Kathmandu',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const value = (type) => parts.find((part) => part.type === type).value
  return `${value('year')}-${value('month')}-${value('day')}`
}

export function parseNepaliHolidayMonth(payload, year, month) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12 ||
      !Array.isArray(payload?.days) || payload.days.length < 28 || payload.days.length > 35) {
    throw new Error('Holiday calendar data has an invalid month format.')
  }

  const holidays = new Map()
  for (const day of payload.days) {
    const dayOfMonth = nepaliNumber(day?.n)
    const name = typeof day?.f === 'string' ? day.f.trim() : ''
    if (day?.h !== true || !name || !dayOfMonth || dayOfMonth > 32) continue
    const date = gregorianKey(new NepaliDate(year, month - 1, dayOfMonth).toJsDate())
    holidays.set(date, { id: `holiday-${year}-${month}-${dayOfMonth}`, date, title: name })
  }
  return [...holidays.values()].sort((a, b) => a.date.localeCompare(b.date))
}
