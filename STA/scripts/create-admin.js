// Creates one real admin account. Run from the app folder: node scripts/create-admin.js
const crypto = require('crypto')
const readline = require('readline')
const bcrypt = require('bcryptjs')
const { PrismaClient } = require('@prisma/client')
const { databaseTarget } = require('./db-target')

const prisma = new PrismaClient()

async function main() {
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

    console.log(`Database: ${databaseTarget()}`)
    if ((await ask('Create this admin there? Type "yes" to confirm: ')) !== 'yes') {
      console.log('Nothing was created.')
      return
    }

    if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
      throw new Error('A user with that email already exists. Nothing was changed.')
    }

    const password = crypto.randomBytes(18).toString('base64url')
    await prisma.user.create({
      data: { name, email, password: await bcrypt.hash(password, 12), role: 'admin', mustChangePassword: true },
    })
    console.log(`Admin created. Password (shown only once): ${password}`)
    console.log('It has to be changed at the first login.')
  } finally {
    rl.close()
  }
}

main()
  .catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
