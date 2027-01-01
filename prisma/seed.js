import crypto from 'node:crypto'
import { PrismaClient } from '@prisma/client'

if (process.env.NODE_ENV === 'production') {
  throw new Error('Development seed is disabled in production.')
}

const password = process.env.DEV_SEED_PASSWORD
if (typeof password !== 'string' || password.length < 12) {
  throw new Error('Set DEV_SEED_PASSWORD to a unique password of at least 12 characters.')
}

const prisma = new PrismaClient()
try {
  const email = process.env.DEV_SEED_EMAIL || 'dev@focusflow.local'
  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    console.log(`Development account already exists: ${email}`)
  } else {
    const salt = crypto.randomBytes(16).toString('hex')
    const passwordHash = crypto.scryptSync(password, salt, 64).toString('hex')
    await prisma.user.create({
      data: { name: 'Development User', email, passwordHash, passwordSalt: salt },
    })
    console.log(`Created development account: ${email}`)
  }
} finally {
  await prisma.$disconnect()
}
