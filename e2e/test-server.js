import { PGlite } from '@electric-sql/pglite'
import { randomBytes } from 'node:crypto'
import { createApp, SCHEMA } from '../server/app.js'
import { NORMALIZED_SCHEMA } from '../server/normalized-sync.js'

const db = new PGlite()
for (const statement of SCHEMA) await db.query(statement)
for (const statement of NORMALIZED_SCHEMA) await db.query(statement)

const app = createApp({
  db,
  password: process.env.APP_PASSWORD || randomBytes(32).toString('base64url'),
  secret: process.env.TOKEN_SECRET || randomBytes(32).toString('base64url'),
  origins: [process.env.E2E_APP_ORIGIN || 'http://127.0.0.1:5173'],
})

const server = app.listen(3300, '127.0.0.1')
server.on('listening', () => console.log('E2E backend ready on port 3300 (PGlite test database)'))

async function shutdown() {
  server.close(async () => {
    await db.close()
    process.exit(0)
  })
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
