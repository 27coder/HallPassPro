import 'server-only'
import { prisma, TRANSACTION } from './db'
import type { Refused } from './change-pass'
import { DEMO_LOGIN_FIXED, isDemoLogin } from './security/demo'
import { isLocked } from './security/lockout'
import { countersOf } from './security/login'
import { oneTimePassword, oneTimeUntil } from './security/passwords'

// For everyone who can log in: staff, and students in the apps where they do.

/** The ids of those who can't log in right now, somewhere, after too many wrong passwords. */
export async function lockedPeople(people: { id: string; email: string }[]): Promise<Set<string>> {
  const rows = await prisma.loginAttempt.findMany({
    where: {
      OR: [{ email: { in: people.map((person) => person.email) } }, { email: { startsWith: 'device:' }, lockedUntil: { gt: new Date() } }],
    },
  })
  const ids = new Map(people.map((person) => [person.email, person.id]))
  // "device:", the id, and the name of the browser.
  return new Set(rows.filter(isLocked).flatMap(({ email }) => ids.get(email) ?? email.split(':')[1] ?? []))
}

const NOT_FOUND: Refused = { message: 'That person was not found.', status: 404 }

/** Gives someone a new one-time password, ends their logins and unlocks them. */
export async function resetPassword(id: string, adminId: string): Promise<Refused | { password: string }> {
  if (id === adminId) return { message: 'Use "Change Password" for your own password.', status: 409 }
  const { password, hash } = await oneTimePassword()

  return prisma.$transaction(async (tx) => {
    const person = await tx.user.findUnique({ where: { id }, select: { name: true, email: true, role: true } })
    if (!person) return NOT_FOUND
    if (isDemoLogin(person.email)) return { message: DEMO_LOGIN_FIXED, status: 403 as const }

    await tx.user.update({
      where: { id },
      data: {
        password: hash,
        passwordExpiresAt: oneTimeUntil(person.role),
        mustChangePassword: true,
        tokenVersion: { increment: 1 },
      },
    })
    await tx.loginAttempt.deleteMany({ where: countersOf({ id, email: person.email }) })
    await tx.auditLog.create({
      data: { action: 'password_reset', actorId: adminId, targetId: id, details: `Reset the password of ${person.name} (${person.email})` },
    })
    return { password }
  }, TRANSACTION)
}

export async function unlock(id: string, adminId: string): Promise<Refused | null> {
  return prisma.$transaction(async (tx) => {
    const person = await tx.user.findUnique({ where: { id }, select: { name: true, email: true } })
    if (!person) return NOT_FOUND
    const { count } = await tx.loginAttempt.deleteMany({ where: countersOf({ id, email: person.email }) })
    if (count > 0) {
      await tx.auditLog.create({
        data: { action: 'login_unlocked', actorId: adminId, targetId: id, details: `Unlocked the login of ${person.name}` },
      })
    }
    return null
  }, TRANSACTION)
}
