import pg from 'pg'
import nodemailer from 'nodemailer'
import { fileURLToPath } from 'node:url'
import { createApp, SCHEMA } from './app.js'
import { importLegacyItems } from './normalized-sync.js'

const {
  DATABASE_URL,
  TOKEN_SECRET,
  ALLOWED_ORIGIN,
  PORT = 3000,
  APP_URL = process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173',
  SMTP_HOST,
  SMTP_PORT = '587',
  SMTP_USER,
  SMTP_PASSWORD,
  SMTP_FROM,
} = process.env

if (!DATABASE_URL || !TOKEN_SECRET) {
  console.error('Set DATABASE_URL and TOKEN_SECRET')
  process.exit(1)
}

const db = new pg.Pool({ connectionString: DATABASE_URL })
db.on('error', (err) => console.error(err)) // Neon closes idle connections
for (const sql of SCHEMA) await db.query(sql)
await importLegacyItems(db)

const smtpPort = Number(SMTP_PORT)
const smtpReady = Boolean(
  SMTP_HOST && SMTP_USER && SMTP_PASSWORD && SMTP_FROM &&
  Number.isInteger(smtpPort) && smtpPort > 0 && smtpPort < 65536,
)
let sendReset
if (smtpReady) {
  const mailer = nodemailer.createTransport({
    host: SMTP_HOST,
    port: smtpPort,
    secure: smtpPort === 465,
    requireTLS: smtpPort !== 465,
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
  })
  sendReset = async ({ user, url }) => mailer.sendMail({
    from: SMTP_FROM,
    to: user.email,
    subject: 'Reset your FocusFlow password',
    text: `Hello ${user.name},\n\nUse this link to reset your FocusFlow password. It expires in one hour:\n${url}\n\nIf you did not request this, you can ignore this email.`,
  })
} else if (SMTP_HOST) {
  console.warn('SMTP configuration is incomplete; password reset email delivery is unavailable.')
}

const app = createApp({
  db,
  secret: TOKEN_SECRET,
  origins: [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'https://abisha-aryal.github.io',
    ...(ALLOWED_ORIGIN || '').split(','),
    process.env.RENDER_EXTERNAL_URL,
  ].map((origin) => origin?.trim()).filter(Boolean),
  sendReset,
  appUrl: APP_URL,
  staticDir: fileURLToPath(new URL('../dist/', import.meta.url)),
  secureCookies: process.env.NODE_ENV === 'production',
})
setInterval(() => app.locals.push.tick().catch(console.error), 15000)
app.listen(PORT, () => console.log(`FocusFlow server on port ${PORT}`))
