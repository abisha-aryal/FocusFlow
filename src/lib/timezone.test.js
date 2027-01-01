import test from 'node:test'
import assert from 'node:assert/strict'
import { timezoneOffsetMinutes, zonedTimeToInstant } from './timezone.js'

test('converts Kathmandu reminder times using the selected timezone, not the device zone', () => {
  assert.equal(timezoneOffsetMinutes('Asia/Kathmandu', new Date('2027-01-01T00:00:00Z')), 345)
  assert.equal(
    zonedTimeToInstant('2027-01-01', '09:00', 'Asia/Kathmandu'),
    Date.UTC(2027, 0, 1, 3, 15),
  )
})

test('calculates daylight-saving offsets for the reminder date', () => {
  assert.equal(timezoneOffsetMinutes('America/New_York', new Date('2026-07-01T12:00:00Z')), -240)
  assert.equal(
    zonedTimeToInstant('2026-07-01', '09:00', 'America/New_York'),
    Date.UTC(2026, 6, 1, 13),
  )
})

test('rejects malformed reminder dates and times', () => {
  assert.throws(() => zonedTimeToInstant('2027-1-01', '09:00'), RangeError)
  assert.throws(() => zonedTimeToInstant('2027-01-01', '9:00'), RangeError)
  assert.throws(() => zonedTimeToInstant('2027-02-30', '09:00'), RangeError)
})
