import crypto from 'node:crypto'
import express from 'express'
import cors from 'cors'
import { createPush, PUSH_SCHEMA } from './push.js'

const COLLECTIONS = ['assignments', 'subjects', 'topics', 'events', 'goals', 'todos', 'sessions']
const TOKEN_DAYS = 90

export const SCHEMA = [
  'CREATE SEQUENCE IF NOT EXISTS items_seq',
  `CREATE TABLE IF NOT EXISTS items (
    collection text NOT NULL,
    id text NOT NULL,
    data jsonb,
    at bigint NOT NULL,
    seq bigint NOT NULL,
    PRIMARY KEY (collection, id)
  )`,
  ...PUSH_SCHEMA,
]

const hash = (text) => crypto.createHash('sha256').update(text).digest()
const same = (a, b) => crypto.timingSafeEqual(hash(a), hash(b))

// db needs one method: query(sql, params) -> { rows }
export function createApp({ db, password, secret, origins, send }) {
  const app = express()
  const push = createPush(db, send)
  app.locals.push = push
  app.set('trust proxy', 1)
  app.use(cors({ origin: origins }))
  app.use(express.json({ limit: '2mb' }))

  // changing the password also signs out every device
  const sign = (expires) =>
    crypto.createHmac('sha256', secret + password).update(String(expires)).digest('hex')

  const auth = (req, res, next) => {
    const [expires, signature] = (req.headers.authorization || '').replace('Bearer ', '').split('.')
    if (!signature || Number(expires) < Date.now() || !same(signature, sign(expires))) {
      return res.status(401).json({ error: 'Please log in again' })
    }
    next()
  }

  // slow down password guessing: 10 wrong tries per 15 minutes
  const failures = new Map()

  app.get('/health', (req, res) => res.json({ ok: true }))

  app.post('/login', (req, res) => {
    const now = Date.now()
    const recent = (failures.get(req.ip) || []).filter((t) => now - t < 15 * 60 * 1000)
    if (recent.length >= 10) return res.status(429).json({ error: 'Too many tries. Wait 15 minutes.' })
    if (typeof req.body?.password !== 'string' || !same(req.body.password, password)) {
      failures.set(req.ip, [...recent, now])
      return res.status(401).json({ error: 'Wrong password' })
    }
    failures.delete(req.ip)
    const expires = now + TOKEN_DAYS * 86400000
    res.json({ token: `${expires}.${sign(expires)}` })
  })

  // run syncs one at a time so no change is skipped by another device's cursor
  let queue = Promise.resolve()

  async function sync(since, changes) {
    for (const c of changes) {
      // newest edit wins; data = null means the item was deleted
      await db.query(
        `INSERT INTO items (collection, id, data, at, seq)
         VALUES ($1, $2, $3, $4, nextval('items_seq'))
         ON CONFLICT (collection, id) DO UPDATE
         SET data = EXCLUDED.data, at = EXCLUDED.at, seq = nextval('items_seq')
         WHERE EXCLUDED.at >= items.at`,
        [c.collection, c.id, c.data === null ? null : JSON.stringify(c.data), Math.min(c.at, Date.now())],
      )
    }
    const { rows } = await db.query(
      'SELECT collection, id, data, at, seq FROM items WHERE seq > $1 ORDER BY seq',
      [since],
    )
    return {
      cursor: rows.length ? Number(rows.at(-1).seq) : since,
      changes: rows.map((r) => ({ collection: r.collection, id: r.id, data: r.data, at: Number(r.at) })),
    }
  }

  app.post('/sync', auth, async (req, res, next) => {
    const { since = 0, changes = [] } = req.body || {}
    const valid =
      Number.isInteger(since) &&
      Array.isArray(changes) &&
      changes.every(
        (c) =>
          c && COLLECTIONS.includes(c.collection) && typeof c.id === 'string' &&
          c.id.length <= 100 && Number.isInteger(c.at) && typeof c.data === 'object',
      )
    if (!valid) return res.status(400).json({ error: 'Bad request' })
    const job = queue.then(() => sync(since, changes))
    queue = job.catch(() => {})
    try {
      const result = await job
      if (changes.length) push.changed()
      res.json(result)
    } catch (err) {
      next(err)
    }
  })

  // an outside timer opens this every minute: it wakes the server and sends what is due
  app.get('/tick', async (req, res, next) => {
    try {
      await push.tick()
      res.send('ok')
    } catch (err) {
      next(err)
    }
  })

  app.get('/push/key', auth, async (req, res, next) => {
    try {
      res.json({ key: await push.publicKey() })
    } catch (err) {
      next(err)
    }
  })

  app.post('/push/subscribe', auth, async (req, res, next) => {
    const { sub, tz } = req.body || {}
    if (!sub?.endpoint?.startsWith('https://') || !sub.keys || !Number.isInteger(tz)) {
      return res.status(400).json({ error: 'Bad request' })
    }
    try {
      await push.subscribe(sub, tz)
      res.json({ ok: true })
    } catch (err) {
      next(err)
    }
  })

  app.post('/push/timer', auth, async (req, res, next) => {
    const { endsAt, mode } = req.body || {}
    if (!(endsAt === null || Number.isInteger(endsAt)) || !['focus', 'break'].includes(mode)) {
      return res.status(400).json({ error: 'Bad request' })
    }
    try {
      await push.setTimer(endsAt, mode)
      res.json({ ok: true })
    } catch (err) {
      next(err)
    }
  })

  app.use((err, req, res, next) => {
    console.error(err)
    res.status(err.status || 500).json({ error: 'Server error' })
  })

  return app
}
