// Creates one real admin account. Run from the app folder: node scripts/create-admin.js
const crypto = require('crypto')
const readline = require('readline')
const bcrypt = require('bcryptjs')
const { withDatabase } = require('./db-target')

const DAYS = 7

async function main(prisma, target) {
  const rl = readline.createInterface({ input: process.stdin })
  const lines = rl[Symbol.asyncIterator]()
  const ask = async (question) => {
    process.stdout.write(question)
    const { value, done } = await lines.next()
    if (done) throw new Error('No input. Nothing was created.')
    return value.trim()
  }

  try {
    const name = await ask('Admin name: ')
    const email = (await ask('Admin email: ')).toLowerCase()
    if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      throw new Error('A name and a valid email are required. Nothing was created.')
    }

    console.log(`Database: ${target}`)
    if (await prisma.user.findFirst({ where: { email: { endsWith: '@example.com' } }, select: { id: true } })) {
      console.log('Careful: this database has demo accounts, whose passwords are public. Use a new, empty one for real people.')
    }
    if ((await ask('Create this admin there? Type "yes" to confirm: ')) !== 'yes') {
      console.log('Nothing was created.')
      return
    }

    if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
      throw new Error('A user with that email already exists. Nothing was changed.')
    }

    const password = crypto.randomBytes(18).toString('base64url')
    const hash = await bcrypt.hash(password, 12)
    const passwordExpiresAt = new Date(Date.now() + DAYS * 24 * 60 * 60 * 1000)
    await prisma.$transaction(async (tx) => {
      const { id } = await tx.user.create({
        data: { name, email, password: hash, role: 'admin', mustChangePassword: true, passwordExpiresAt },
      })
      const details = `Added ${name} (${email}, Admin) with the create-admin script`
      await tx.auditLog.create({ data: { action: 'staff_added', actorId: id, targetId: id, details } })
    })
    console.log(`Admin created. Password (shown only once): ${password}`)
    console.log(`It works for ${DAYS} days, and has to be changed at the first login.`)
  } finally {
    rl.close()
  }
}

withDatabase(main)
