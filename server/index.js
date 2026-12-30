import pg from 'pg'
import { createApp, SCHEMA } from './app.js'

const { DATABASE_URL, APP_PASSWORD, TOKEN_SECRET, ALLOWED_ORIGIN, PORT = 3000 } = process.env

if (!DATABASE_URL || !APP_PASSWORD || !TOKEN_SECRET) {
  console.error('Set DATABASE_URL, APP_PASSWORD and TOKEN_SECRET')
  process.exit(1)
}
if (APP_PASSWORD.length < 8) {
  console.error('APP_PASSWORD must be at least 8 characters')
  process.exit(1)
}

const db = new pg.Pool({ connectionString: DATABASE_URL })
db.on('error', (err) => console.error(err)) // Neon closes idle connections
for (const sql of SCHEMA) await db.query(sql)

const app = createApp({
  db,
  password: APP_PASSWORD,
  secret: TOKEN_SECRET,
  origins: (ALLOWED_ORIGIN || 'http://localhost:5173').split(','),
})
setInterval(() => app.locals.push.tick().catch(console.error), 15000)
app.listen(PORT, () => console.log(`FocusFlow server on port ${PORT}`))
