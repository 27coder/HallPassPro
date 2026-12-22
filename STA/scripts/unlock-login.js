// Unlocks a login after too many wrong passwords. Run from the app folder: node scripts/unlock-login.js someone@school.org
const { PrismaClient } = require('@prisma/client')
const { databaseTarget } = require('./db-target')

const prisma = new PrismaClient()

async function main() {
  const email = (process.argv[2] ?? '').trim().toLowerCase()
  if (!email.includes('@')) throw new Error('Usage: node scripts/unlock-login.js someone@school.org')

  console.log(`Database: ${databaseTarget()}`)
  const { count } = await prisma.loginAttempt.deleteMany({ where: { email } })
  console.log(count ? 'Unlocked. They can log in now.' : 'That login was not locked. Nothing was changed.')
}

main()
  .catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
