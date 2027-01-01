import { read, write } from './storage'
import { parseNepaliHolidayMonth } from './nepali-holidays-data'

const CACHE_KEY = 'nepaliHolidayCache'
const CACHE_TTL = 24 * 60 * 60 * 1000
export const NEPALI_HOLIDAY_SOURCE =
  'https://raw.githubusercontent.com/S4NKALP/nepali-calendar-api/main/data'

export async function loadNepaliHolidayMonth(year, month, signal) {
  const key = `${year}/${month}`
  const stored = read(CACHE_KEY, {})
  const cache = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {}
  const entry = cache[key]
  const cached = entry && Number.isFinite(entry.fetchedAt) && Array.isArray(entry.holidays) ? entry : null
  const now = Date.now()
  if (cached && now - cached.fetchedAt < CACHE_TTL) {
    return { holidays: cached.holidays, cached: true, stale: false }
  }

  try {
    const response = await fetch(`${NEPALI_HOLIDAY_SOURCE}/${year}/${month}.json`, {
      headers: { Accept: 'application/json' },
      signal,
    })
    if (!response.ok) throw new Error(`Holiday calendar request failed with status ${response.status}.`)
    const holidays = parseNepaliHolidayMonth(await response.json(), year, month)
    const nextCache = { ...cache, [key]: { fetchedAt: now, holidays } }
    const recentEntries = Object.entries(nextCache)
      .sort((a, b) => b[1].fetchedAt - a[1].fetchedAt)
      .slice(0, 36)
    write(CACHE_KEY, Object.fromEntries(recentEntries))
    return { holidays, cached: false, stale: false }
  } catch (error) {
    if (signal?.aborted) throw error
    if (cached) return { holidays: cached.holidays, cached: true, stale: true }
    throw error
  }
}
