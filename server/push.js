// Sends reminders to your phone even when FocusFlow is closed
import * as webpush from 'web-push'

const SUBJECT = 'https://abisha-aryal.github.io/FocusFlow/'
const LATE = 30 * 60000 // still send if the server was asleep for up to 30 minutes
const SOURCES = { todos: 'date', events: 'date', assignments: 'due', goals: 'target' }

export const PUSH_SCHEMA = [
  'CREATE TABLE IF NOT EXISTS settings (name text PRIMARY KEY, value jsonb NOT NULL)',
  'CREATE TABLE IF NOT EXISTS push_subs (endpoint text PRIMARY KEY, sub jsonb NOT NULL, tz integer NOT NULL)',
  'CREATE TABLE IF NOT EXISTS push_sent (key text PRIMARY KEY)',
]

// the server's own keys are made once and kept in the database
async function vapidKeys(db) {
  await db.query(
    "INSERT INTO settings (name, value) VALUES ('vapid', $1) ON CONFLICT (name) DO NOTHING",
    [JSON.stringify(webpush.generateVAPIDKeys())],
  )
  const { rows } = await db.query("SELECT value FROM settings WHERE name = 'vapid'")
  return rows[0].value
}

// every time a reminder should ring. tz = minutes ahead of UTC (Nepal is 345)
export function reminders(rows, tz) {
  const list = []
  for (const { collection, data: item } of rows) {
    const date = item?.[SOURCES[collection]]
    if (!date || item.remind !== 'Yes') continue
    if (item.done || item.status === 'Done' || Number(item.progress) >= 100) continue
    for (const [at, label] of [[item.time, 'Reminder'], [item.end, 'Time over']]) {
      if (!at) continue
      const due = Date.parse(`${date}T${at}:00Z`) - tz * 60000
      if (due) list.push({ due, key: `${item.id}@${date}T${at}`, title: `${label}: ${item.title}`, body: `Set for ${at}` })
    }
  }
  return list
}

export function createPush(db, send = webpush.sendNotification) {
  let cache // kept in memory, so checking every minute does not keep the database awake
  let keys

  const getKeys = async () => (keys ??= await vapidKeys(db))

  const load = async () => {
    const subs = (await db.query('SELECT endpoint, sub, tz FROM push_subs')).rows
    const items = (await db.query('SELECT collection, data FROM items WHERE data IS NOT NULL')).rows
    const timer = (await db.query("SELECT value FROM settings WHERE name = 'timer'")).rows[0]?.value
    return { subs, items, timer }
  }

  let running = false
  async function tick(now = Date.now()) {
    if (running) return
    running = true
    try {
      cache ??= await load()
      const { subs, items, timer } = cache
      if (!subs.length) return
      const due = reminders(items, subs[0].tz)
      if (timer?.endsAt) {
        const focus = timer.mode === 'focus'
        due.push({
          due: timer.endsAt,
          key: `timer@${timer.endsAt}`,
          title: focus ? '25 minutes done!' : 'Break is over',
          body: focus ? 'Great work. Take a break.' : 'Ready to focus again?',
        })
      }
      const { privateKey, publicKey } = await getKeys()
      for (const r of due) {
        if (r.due > now || now - r.due > LATE) continue
        cache.sent ??= new Set()
        if (cache.sent.has(r.key)) continue
        cache.sent.add(r.key)
        const fresh = await db.query(
          'INSERT INTO push_sent (key) VALUES ($1) ON CONFLICT DO NOTHING RETURNING key',
          [r.key],
        )
        if (!fresh.rows.length) continue
        for (const s of subs) {
          try {
            await send(s.sub, JSON.stringify({ title: r.title, body: r.body, tag: r.key }), {
              vapidDetails: { subject: SUBJECT, publicKey, privateKey },
              TTL: 3600,
              urgency: 'high',
            })
          } catch (err) {
            // the phone removed the app or turned notifications off
            if (err.statusCode === 404 || err.statusCode === 410) {
              await db.query('DELETE FROM push_subs WHERE endpoint = $1', [s.endpoint])
              cache = undefined
            } else console.error(err.statusCode, err.body || err.message)
          }
        }
      }
    } finally {
      running = false
    }
  }

  return {
    tick,
    changed: () => { cache = undefined },
    publicKey: async () => (await getKeys()).publicKey,
    async subscribe(sub, tz) {
      await db.query(
        `INSERT INTO push_subs (endpoint, sub, tz) VALUES ($1, $2, $3)
         ON CONFLICT (endpoint) DO UPDATE SET sub = EXCLUDED.sub, tz = EXCLUDED.tz`,
        [sub.endpoint, JSON.stringify(sub), tz],
      )
      cache = undefined
    },
    async setTimer(endsAt, mode) {
      await db.query(
        `INSERT INTO settings (name, value) VALUES ('timer', $1)
         ON CONFLICT (name) DO UPDATE SET value = EXCLUDED.value`,
        [JSON.stringify({ endsAt, mode })],
      )
      cache = undefined
    },
  }
}
