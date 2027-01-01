import test from 'node:test'
import assert from 'node:assert/strict'
import { parseNepaliHolidayMonth } from './nepali-holidays-data.js'

const monthWith = (day, name) => {
  const days = Array.from({ length: 30 }, () => ({ n: '', f: '', h: false }))
  const nepaliDay = String(day).replace(/\d/g, (digit) => '०१२३४५६७८९'[Number(digit)])
  days[day - 1] = { n: nepaliDay, f: name, h: true }
  if (day !== 2) days[1] = { n: '२', f: '', h: true }
  if (day !== 3) days[2] = { n: '३', f: 'Festival without holiday flag', h: false }
  return { days }
}

test('parses named holidays, skips plain Saturdays, and converts 2083 dates', () => {
  const april = parseNepaliHolidayMonth(monthWith(1, 'Nepali New Year'), 2083, 1)
  assert.deepEqual(april, [{
    id: 'holiday-2083-1-1',
    date: '2026-04-14',
    title: 'Nepali New Year',
  }])

  const may = parseNepaliHolidayMonth(monthWith(15, 'Named Holiday'), 2083, 2)
  assert.equal(may.find((holiday) => holiday.title === 'Named Holiday').date, '2026-05-29')

  const march = parseNepaliHolidayMonth(monthWith(8, 'Named Holiday'), 2083, 12)
  assert.equal(march.find((holiday) => holiday.title === 'Named Holiday').date, '2027-03-22')
})

test('rejects an invalid monthly feed shape', () => {
  assert.throws(() => parseNepaliHolidayMonth({ days: [] }, 2083, 1), /invalid month format/)
})
