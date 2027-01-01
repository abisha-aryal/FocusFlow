import crypto from 'node:crypto'
import express from 'express'
import cors from 'cors'
import { createPush, PUSH_SCHEMA } from './push.js'
import { syncNormalized } from './normalized-sync.js'

const COLLECTIONS = ['assignments', 'subjects', 'topics', 'events', 'goals', 'todos', 'sessions', 'habits']
const TOKEN_DAYS = 30
const rateLimiter = (limit, windowMs) => {
  const buckets = new Map()
  let lastCleanup = 0
  return (req, res, next) => {
    const now = Date.now()
    if (now - lastCleanup >= windowMs) {
      for (const [ip, bucket] of buckets) {
        if (bucket.resetAt <= now) buckets.delete(ip)
      }
      lastCleanup = now
    }

    const ip = req.ip
    let bucket = buckets.get(ip)
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs }
      buckets.set(ip, bucket)
    }
    bucket.count += 1
    const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))
    res.setHeader('RateLimit-Limit', String(limit))
    res.setHeader('RateLimit-Remaining', String(Math.max(0, limit - bucket.count)))
    res.setHeader('RateLimit-Reset', String(retryAfter))
    if (bucket.count > limit) {
      res.setHeader('Retry-After', String(retryAfter))
      return res.status(429).json({ error: 'Too many requests. Try again later.' })
    }
    next()
  }
}
const DEFAULT_SCHEDULE = {
  schoolDays: [1, 2, 3, 4, 5],
  schoolStart: '16:00',
  schoolEnd: '21:00',
  holidayStart: '08:00',
  holidayEnd: '20:00',
  studyMinutes: 25,
  breakMinutes: 5,
  assignmentHorizonDays: 3,
}
const clockMinutes = (value) => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value || '')
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}
const validSchedule = (schedule) => {
  if (!schedule || typeof schedule !== 'object' || Array.isArray(schedule)) return false
  const days = schedule.schoolDays
  return Array.isArray(days) &&
    days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6) &&
    new Set(days).size === days.length &&
    clockMinutes(schedule.schoolStart) !== null &&
    clockMinutes(schedule.schoolEnd) > clockMinutes(schedule.schoolStart) &&
    clockMinutes(schedule.holidayStart) !== null &&
    clockMinutes(schedule.holidayEnd) > clockMinutes(schedule.holidayStart) &&
    Number.isInteger(schedule.studyMinutes) && schedule.studyMinutes >= 5 && schedule.studyMinutes <= 180 &&
    Number.isInteger(schedule.breakMinutes) && schedule.breakMinutes >= 0 && schedule.breakMinutes <= 60 &&
    Number.isInteger(schedule.assignmentHorizonDays) &&
    schedule.assignmentHorizonDays >= 1 && schedule.assignmentHorizonDays <= 14
}

export const SCHEMA = [
  'CREATE SEQUENCE IF NOT EXISTS items_seq',
  `CREATE TABLE IF NOT EXISTS users (
    id text PRIMARY KEY,
    name text NOT NULL,
    email text UNIQUE NOT NULL,
    password_hash text NOT NULL,
    password_salt text NOT NULL,
    settings jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS password_reset (
    token_hash text PRIMARY KEY,
    user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS items (
    collection text NOT NULL,
    id text NOT NULL,
    data jsonb,
    at bigint NOT NULL,
    seq bigint NOT NULL,
    owner_id text NOT NULL,
    PRIMARY KEY (collection, id, owner_id)
  )`,
  ...PUSH_SCHEMA,
]

const hash = (text) => crypto.createHash('sha256').update(text).digest()
const same = (a, b) => crypto.timingSafeEqual(hash(a), hash(b))

const passwordHash = (password, salt = crypto.randomBytes(16).toString('hex')) =>
  crypto.scryptSync(password, salt, 64).toString('hex') + ':' + salt
const verifyPassword = (password, stored) => {
  const [digest, salt] = stored.split(':')
  if (!digest || !salt) return false
  const actual = crypto.scryptSync(password, salt, 64).toString('hex')
  return crypto.timingSafeEqual(Buffer.from(digest, 'hex'), Buffer.from(actual, 'hex'))
}
const newId = () => crypto.randomBytes(16).toString('hex')
const cookieName = 'focusflow_session'
const readCookie = (req) => {
  const cookies = req.headers.cookie || ''
  const entry = cookies.split(';').map((item) => item.trim()).find((item) => item.startsWith(`${cookieName}=`))
  if (!entry) return ''
  try {
    return decodeURIComponent(entry.slice(cookieName.length + 1))
  } catch {
    return ''
  }
}

// db needs one method: query(sql, params) -> { rows }
export function createApp({ db, secret, origins, send, sendReset, appUrl, staticDir, secureCookies = false }) {
  const app = express()
  const push = createPush(db, send)
  app.locals.push = push
  app.set('trust proxy', 1)
  app.disable('x-powered-by')
  const allowedOrigins = new Set(origins || [])
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
    if (secureCookies && req.secure) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
    }
    next()
  })
  app.use(cors({ origin: origins, credentials: true, exposedHeaders: ['X-FocusFlow-Token'] }))
  app.use(express.json({ limit: '2mb' }))
  app.use((req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
        req.headers.origin && !allowedOrigins.has(req.headers.origin)) {
      return res.status(403).json({ error: 'Request origin is not allowed.' })
    }
    next()
  })

  const sign = (expires, userId, salt) =>
    crypto.createHmac('sha256', secret).update(`${expires}.${userId}.${salt}`).digest('hex')

  const parseToken = (req) => {
    const authorization = req.get('authorization') || ''
    const bearer = /^Bearer\s+(\S+)$/i.exec(authorization)
    if (authorization && !bearer) return null
    const source = bearer ? 'bearer' : 'cookie'
    const token = bearer ? bearer[1] : readCookie(req)
    const [expires, userId, salt, signature, extra] = token.split('.')
    if (extra || !signature || !salt || !Number.isFinite(Number(expires)) || Number(expires) < Date.now()) return null
    if (!same(signature, sign(Number(expires), userId, salt))) return null
    return { userId, salt, source }
  }

  const auth = async (req, res, next) => {
    const parsed = parseToken(req)
    if (!parsed) {
      return res.status(401).json({ error: 'Please log in again' })
    }
    try {
      const { rows } = await db.query(
        'SELECT id, name, email, password_salt FROM users WHERE id = $1',
        [parsed.userId],
      )
      if (!rows[0] || rows[0].password_salt !== parsed.salt) {
        return res.status(401).json({ error: 'Please log in again' })
      }
      req.userId = rows[0].id
      req.account = rows[0]
      const token = issueSession(res, Date.now() + TOKEN_DAYS * 86400000, rows[0].id, rows[0].password_salt)
      if (parsed.source === 'bearer') res.setHeader('X-FocusFlow-Token', token)
      next()
    } catch (err) {
      next(err)
    }
  }

  const issueSession = (res, expires, userId, salt) => {
    const token = `${expires}.${userId}.${salt}.${sign(expires, userId, salt)}`
    const sameSite = secureCookies ? 'None' : 'Lax'
    res.setHeader(
      'Set-Cookie',
      `${cookieName}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=${TOKEN_DAYS * 86400}${secureCookies ? '; Secure' : ''}`,
    )
    return token
  }
  const clearSession = (res) => {
    const sameSite = secureCookies ? 'None' : 'Lax'
    res.setHeader(
      'Set-Cookie',
      `${cookieName}=; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=0${secureCookies ? '; Secure' : ''}`,
    )
  }

  const limitLogin = rateLimiter(10, 15 * 60 * 1000)

  app.get('/health', (req, res) => res.json({ ok: true }))

  app.post('/register', async (req, res, next) => {
    const name = String(req.body?.name || '').trim()
    const email = String(req.body?.email || '').trim().toLowerCase()
    const candidate = req.body?.password
    if (name.length < 2 || name.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        typeof candidate !== 'string' || candidate.length < 8 || candidate.length > 128) {
      return res.status(400).json({ error: 'Enter a name and a valid email with an 8-character password.' })
    }
    try {
      const id = newId()
      const [digest, salt] = passwordHash(candidate).split(':')
      await db.query(
        `INSERT INTO users (id, name, email, password_hash, password_salt)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, name, email, digest, salt],
      )
      const expires = Date.now() + TOKEN_DAYS * 86400000
      const token = issueSession(res, expires, id, salt)
      res.status(201).json({
        user: { id, name, email },
        ...(req.get('x-auth-mode') === 'bearer' && { token }),
      })
    } catch (err) {
      if (String(err?.message || '').toLowerCase().includes('unique') || err?.code === '23505') {
        return res.status(409).json({ error: 'An account with this email already exists.' })
      }
      next(err)
    }
  })

  app.post('/login', limitLogin, async (req, res, next) => {
    const now = Date.now()
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
    const candidate = req.body?.password
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        typeof candidate !== 'string' || candidate.length > 128) {
      return res.status(400).json({ error: 'Enter a valid email address and password.' })
    }
    try {
      const result = await db.query(
        'SELECT id, name, email, password_hash, password_salt FROM users WHERE email = $1',
        [email],
      )
      const user = result.rows[0]
      if (!user || !verifyPassword(candidate, `${user.password_hash}:${user.password_salt}`)) {
        return res.status(401).json({ error: 'Email or password is incorrect.' })
      }
      const expires = now + TOKEN_DAYS * 86400000
      const token = issueSession(res, expires, user.id, user.password_salt)
      res.json({
        user: { id: user.id, name: user.name, email: user.email },
        ...(req.get('x-auth-mode') === 'bearer' && { token }),
      })
    } catch (err) {
      next(err)
    }
  })

  app.get('/session', auth, (req, res) => {
    res.json({ user: { id: req.account.id, name: req.account.name, email: req.account.email } })
  })

  app.post('/logout', (req, res) => {
    clearSession(res)
    res.json({ ok: true })
  })

  app.get('/preferences', auth, async (req, res, next) => {
    try {
      const { rows } = await db.query(
        'SELECT id, name, email, settings FROM users WHERE id = $1',
        [req.userId],
      )
      if (!rows[0]) return res.status(404).json({ error: 'Account not found.' })
      const settings = typeof rows[0].settings === 'string'
        ? JSON.parse(rows[0].settings)
        : rows[0].settings || {}
      res.json({
        user: { id: rows[0].id, name: rows[0].name, email: rows[0].email },
        settings: {
          theme: settings.theme || 'light',
          timeFormat: settings.timeFormat || '12h',
          timezone: settings.timezone || 'Asia/Kathmandu',
          notifications: {
            reminders: settings.notifications?.reminders !== false,
            focus: settings.notifications?.focus !== false,
          },
          schedule: validSchedule(settings.schedule) ? settings.schedule : DEFAULT_SCHEDULE,
        },
      })
    } catch (err) {
      next(err)
    }
  })

  app.put('/preferences', auth, async (req, res, next) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : ''
    const value = req.body?.settings
    const timezone = value?.timezone
    const schedule = value?.schedule ?? DEFAULT_SCHEDULE
    let validTimezone = timezone === 'system'
    if (!validTimezone && typeof timezone === 'string') {
      try {
        new Intl.DateTimeFormat('en', { timeZone: timezone })
        validTimezone = true
      } catch {
        validTimezone = false
      }
    }
    if (
      name.length < 2 || name.length > 80 ||
      !value || typeof value !== 'object' || Array.isArray(value) ||
      !['light', 'dark'].includes(value.theme) ||
      !['12h', '24h'].includes(value.timeFormat) ||
      !validTimezone ||
      !value.notifications || typeof value.notifications !== 'object' ||
      typeof value.notifications.reminders !== 'boolean' ||
      typeof value.notifications.focus !== 'boolean' ||
      !validSchedule(schedule)
    ) {
      return res.status(400).json({ error: 'Enter a valid profile name and preferences.' })
    }
    try {
      const settings = {
        theme: value.theme,
        timeFormat: value.timeFormat,
        timezone,
        notifications: {
          reminders: value.notifications.reminders,
          focus: value.notifications.focus,
        },
        schedule,
      }
      const { rows } = await db.query(
        `UPDATE users SET name = $2, settings = $3, updated_at = now()
         WHERE id = $1 RETURNING id, name, email`,
        [req.userId, name, JSON.stringify(settings)],
      )
      if (!rows[0]) return res.status(404).json({ error: 'Account not found.' })
      res.json({ user: rows[0], settings })
    } catch (err) {
      next(err)
    }
  })

  app.post('/password-reset/request', async (req, res, next) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' })
    }
    if (!sendReset) {
      return res.status(503).json({ error: 'Password reset email delivery is not configured on this server.' })
    }
    try {
      const { rows } = await db.query(
        'SELECT id, name, email FROM users WHERE email = $1',
        [email],
      )
      if (!rows[0]) return res.status(202).json({ ok: true })
      const token = crypto.randomBytes(32).toString('hex')
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
      await db.query('DELETE FROM password_reset WHERE user_id = $1', [rows[0].id])
      await db.query(
        'INSERT INTO password_reset (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
        [tokenHash, rows[0].id, new Date(Date.now() + 60 * 60 * 1000)],
      )
      try {
        const url = `${String(appUrl || '').replace(/\/$/, '')}/?reset=${encodeURIComponent(token)}`
        await sendReset({ user: rows[0], token, url })
      } catch {
        await db.query('DELETE FROM password_reset WHERE token_hash = $1', [tokenHash])
        return res.status(503).json({ error: 'Password reset email could not be sent. Check the SMTP configuration.' })
      }
      res.status(202).json({ ok: true })
    } catch (err) {
      next(err)
    }
  })

  app.post('/password-reset/confirm', async (req, res, next) => {
    const token = req.body?.token
    const password = req.body?.password
    if (
      typeof token !== 'string' || !/^[a-f0-9]{64}$/i.test(token) ||
      typeof password !== 'string' || password.length < 8 || password.length > 128
    ) {
      return res.status(400).json({ error: 'The reset link or new password is invalid.' })
    }
    try {
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
      const [digest, salt] = passwordHash(password).split(':')
      const { rows } = await db.query(
        `WITH used AS (
           DELETE FROM password_reset
           WHERE token_hash = $1 AND expires_at > now()
           RETURNING user_id
         )
         UPDATE users SET password_hash = $2, password_salt = $3, updated_at = now()
         FROM used WHERE users.id = used.user_id
         RETURNING users.id`,
        [tokenHash, digest, salt],
      )
      if (!rows.length) return res.status(400).json({ error: 'The reset link is invalid or expired.' })
      res.json({ ok: true })
    } catch (err) {
      next(err)
    }
  })

  // run syncs one at a time so no change is skipped by another device's cursor
  let queue = Promise.resolve()

  app.post('/sync', auth, async (req, res, next) => {
    const { since = 0, changes = [] } = req.body || {}
    const valid =
      Number.isInteger(since) &&
      Array.isArray(changes) &&
      changes.every(
        (c) =>
          c && COLLECTIONS.includes(c.collection) && typeof c.id === 'string' &&
          c.id.length <= 100 && Number.isInteger(c.at) &&
          (c.data === null || (c.data && typeof c.data === 'object' && !Array.isArray(c.data) && c.data.id === c.id)),
      )
    if (!valid) return res.status(400).json({ error: 'Bad request' })
    const job = queue.then(() => syncNormalized(db, since, changes, req.userId))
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
      await push.subscribe(sub, tz, req.userId)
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
      await push.setTimer(endsAt, mode, req.userId)
      res.json({ ok: true })
    } catch (err) {
      next(err)
    }
  })

  if (staticDir) app.use(express.static(staticDir))

  app.use((err, req, res, next) => {
    const status = err.status || 500
    if (status >= 500) console.error(err)
    res.status(status).json({ error: status < 500 ? err.message : 'Server error' })
  })

  return app
}
