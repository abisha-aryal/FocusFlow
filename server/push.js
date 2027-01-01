// Sends reminders to your phone even when FocusFlow is closed
import * as webpush from 'web-push'

const SUBJECT = 'https://abisha-aryal.github.io/FocusFlow/'
const LATE = 30 * 60000 // still send if the server was asleep for up to 30 minutes
const SOURCES = { todos: 'date', events: 'date', assignments: 'due', goals: 'target' }

export const PUSH_SCHEMA = [
  'CREATE TABLE IF NOT EXISTS settings (name text PRIMARY KEY, value jsonb NOT NULL)',
  `CREATE TABLE IF NOT EXISTS push_subs (
    endpoint text PRIMARY KEY,
    sub jsonb NOT NULL,
    tz integer NOT NULL,
    user_id text REFERENCES users(id) ON DELETE CASCADE
  )`,
  'ALTER TABLE push_subs ADD COLUMN IF NOT EXISTS user_id text REFERENCES users(id) ON DELETE CASCADE',
  `CREATE TABLE IF NOT EXISTS reminders (
    id text PRIMARY KEY,
    user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    entity_type text NOT NULL,
    entity_id text NOT NULL,
    remind_at timestamptz NOT NULL,
    sent_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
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
    if (item.done || ['Done', 'Submitted', 'Completed'].includes(item.status) || Number(item.progress) >= 100) continue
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
    const subs = (await db.query('SELECT endpoint, sub, tz, user_id FROM push_subs')).rows
    const [tasks, assignments, events, goals] = await Promise.all([
      db.query('SELECT id, user_id, title, date, start_time, end_time, done, status, metadata FROM tasks'),
      db.query('SELECT id, user_id, title, deadline, status, metadata FROM assignments'),
      db.query('SELECT id, user_id, title, start_at, category, metadata FROM calendar_events'),
      db.query('SELECT id, user_id, title, target, progress, metadata FROM learning_goals'),
    ])
    const dateKey = (value) => value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10)
    const metadata = (value) => typeof value === 'string' ? JSON.parse(value || '{}') : value || {}
    const items = [
      ...tasks.rows.map((row) => {
        const extra = metadata(row.metadata)
        return { collection: 'todos', owner_id: row.user_id, data: {
          ...extra, id: row.id, title: row.title, date: row.date ? dateKey(row.date) : null,
          time: row.start_time, end: row.end_time, done: row.done, status: row.status,
        } }
      }),
      ...assignments.rows.map((row) => {
        const extra = metadata(row.metadata)
        return { collection: 'assignments', owner_id: row.user_id, data: {
          ...extra, id: row.id, title: row.title, due: dateKey(row.deadline), status: row.status,
        } }
      }),
      ...events.rows.map((row) => {
        const extra = metadata(row.metadata)
        return { collection: 'events', owner_id: row.user_id, data: {
          ...extra, id: row.id, title: row.title, date: dateKey(row.start_at), category: row.category,
        } }
      }),
      ...goals.rows.map((row) => {
        const extra = metadata(row.metadata)
        return { collection: 'goals', owner_id: row.user_id, data: {
          ...extra, id: row.id, title: row.title, target: row.target ? dateKey(row.target) : null,
          progress: row.progress,
        } }
      }),
    ]
    const timers = (await db.query("SELECT name, value FROM settings WHERE name LIKE 'timer:%'")).rows
    const userSettings = (await db.query('SELECT id, settings FROM users')).rows
    return {
      subs,
      items,
      timers: new Map(timers.map(({ name, value }) => [name, value])),
      userSettings: new Map(userSettings.map(({ id, settings }) => [id, settings])),
    }
  }

  let running = false
  async function tick(now = Date.now()) {
    if (running) return
    running = true
    try {
      cache ??= await load()
      const { subs, items, timers, userSettings } = cache
      if (!subs.length) return
      const { privateKey, publicKey } = await getKeys()
      const users = new Map()
      for (const sub of subs) {
        if (!sub.user_id) continue
        const group = users.get(sub.user_id) || {
          subs: [],
          items: [],
          settings: userSettings.get(sub.user_id) || {},
        }
        group.subs.push(sub)
        users.set(sub.user_id, group)
      }
      for (const item of items) {
        const group = users.get(item.owner_id)
        if (group) group.items.push(item)
      }
      for (const [userId, group] of users) {
        const notifications = group.settings.notifications || {}
        const due = notifications.reminders === false ? [] : reminders(group.items, group.subs[0].tz)
        const timer = timers.get(`timer:${userId}`)
        if (timer?.endsAt && notifications.focus !== false) {
          const focus = timer.mode === 'focus'
          due.push({
            due: timer.endsAt,
            key: `timer@${timer.endsAt}`,
            title: focus ? '25 minutes done!' : 'Break is over',
            body: focus ? 'Great work. Take a break.' : 'Ready to focus again?',
          })
        }
        for (const reminder of due) {
          if (reminder.due > now || now - reminder.due > LATE) continue
          const key = `${userId}:${reminder.key}`
          cache.sent ??= new Set()
          if (cache.sent.has(key)) continue
          cache.sent.add(key)
          const fresh = await db.query(
            'INSERT INTO push_sent (key) VALUES ($1) ON CONFLICT DO NOTHING RETURNING key',
            [key],
          )
          if (!fresh.rows.length) continue
          for (const sub of group.subs) {
            try {
              await send(sub.sub, JSON.stringify({ title: reminder.title, body: reminder.body, tag: reminder.key }), {
                vapidDetails: { subject: SUBJECT, publicKey, privateKey },
                TTL: 3600,
                urgency: 'high',
              })
            } catch (err) {
              if (err.statusCode === 404 || err.statusCode === 410) {
                await db.query('DELETE FROM push_subs WHERE endpoint = $1', [sub.endpoint])
                cache = undefined
              } else console.error(err.statusCode, err.body || err.message)
            }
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
    async subscribe(sub, tz, userId) {
      await db.query(
        `INSERT INTO push_subs (endpoint, sub, tz, user_id) VALUES ($1, $2, $3, $4)
         ON CONFLICT (endpoint) DO UPDATE
         SET sub = EXCLUDED.sub, tz = EXCLUDED.tz, user_id = EXCLUDED.user_id`,
        [sub.endpoint, JSON.stringify(sub), tz, userId],
      )
      cache = undefined
    },
    async setTimer(endsAt, mode, userId) {
      await db.query(
        `INSERT INTO settings (name, value) VALUES ($1, $2)
         ON CONFLICT (name) DO UPDATE SET value = EXCLUDED.value`,
        [`timer:${userId}`, JSON.stringify({ endsAt, mode })],
      )
      cache = undefined
    },
  }
}
