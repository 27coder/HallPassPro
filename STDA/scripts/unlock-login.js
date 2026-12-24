// Unlocks a login after too many wrong passwords. Run from the app folder: node scripts/unlock-login.js someone@school.org
const { withDatabase } = require('./db-target')

async function main(prisma, target) {
  const email = (process.argv[2] ?? '').trim().toLowerCase()
  if (!email.includes('@')) throw new Error('Usage: node scripts/unlock-login.js someone@school.org')

  console.log(`Database: ${target}`)
  const count = await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { email }, select: { id: true, name: true } })
    // The same rows as countersOf() in lib/security/login.ts.
    const own = user ? [{ email: `user:${user.id}` }, { email: { startsWith: `device:${user.id}:` } }] : []
    const rows = await tx.loginAttempt.deleteMany({ where: { OR: [{ email }, ...own] } })
    if (user && rows.count > 0) {
      const details = `Unlocked the login of ${user.name} with the unlock-login script`
      await tx.auditLog.create({ data: { action: 'login_unlocked', actorId: user.id, targetId: user.id, details } })
    }
    return rows.count
  })
  console.log(count ? 'Unlocked. They can log in now.' : 'That login was not locked. Nothing was changed.')
}

withDatabase(main)
