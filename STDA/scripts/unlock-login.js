// Unlocks a login after too many wrong passwords. Run from the app folder: node scripts/unlock-login.js someone@school.org
const { withDatabase } = require('./db-target')

async function main(prisma, target) {
  const email = (process.argv[2] ?? '').trim().toLowerCase()
  if (!email.includes('@')) throw new Error('Usage: node scripts/unlock-login.js someone@school.org')

  console.log(`Database: ${target}`)
  const { count } = await prisma.loginAttempt.deleteMany({ where: { email } })
  console.log(count ? 'Unlocked. They can log in now.' : 'That login was not locked. Nothing was changed.')
}

withDatabase(main)
