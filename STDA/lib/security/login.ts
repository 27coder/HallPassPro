import 'server-only'
import { createHmac } from 'crypto'
import { prisma } from '../db'
import { LOCK_STEPS, MAX_FAILURES } from './lockout'
import { checkPassword, hashPassword, isTooLongForBcrypt, needsNewHash } from './passwords'

// LoginAttempt has two kinds of row:
// - an email: wrong passwords in a row for it, whether or not that user exists.
// - "ip:" and a scrambled address: wrong passwords from there. lockedUntil is when that count starts again.

// Generous, because a whole school usually shares one address.
const IP_FAILURES = 300
const IP_WINDOW_SECONDS = 10 * 60
const KEEP_DAYS = 30

/** minutes is null when only an admin can unlock it. */
export type Attempt = { allowed: true } | { allowed: false; minutes: number | null }

const minutesUntil = (date: Date) => Math.max(1, Math.ceil((date.getTime() - Date.now()) / 60_000))

/**
 * Call before checking a password. It counts the try as a failure first, in one
 * database operation, so many guesses at once can't slip through. clearAttempts()
 * takes it back when the password was right.
 */
export async function startAttempt(email: string): Promise<Attempt> {
  const counted = await prisma.$queryRaw<unknown[]>`
    INSERT INTO "LoginAttempt" AS a ("email", "failures", "updatedAt")
    VALUES (${email}, 1, now() AT TIME ZONE 'UTC')
    ON CONFLICT ("email") DO UPDATE SET
      "failures" = a."failures" + 1,
      "lockedUntil" = now() AT TIME ZONE 'UTC'
        + make_interval(secs => (${LOCK_STEPS}::int[])[a."failures" + 1]),
      "updatedAt" = now() AT TIME ZONE 'UTC'
    WHERE a."failures" < ${MAX_FAILURES}
      AND (a."lockedUntil" IS NULL OR a."lockedUntil" <= now() AT TIME ZONE 'UTC')
    RETURNING 1`
  if (counted.length > 0) return { allowed: true }

  const row = await prisma.loginAttempt.findUnique({ where: { email } })
  if (row && row.failures >= MAX_FAILURES) return { allowed: false, minutes: null }
  return { allowed: false, minutes: minutesUntil(row?.lockedUntil ?? new Date()) }
}

export async function clearAttempts(email: string): Promise<void> {
  const old = new Date(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000)
  await prisma.loginAttempt.deleteMany({
    where: { OR: [{ email }, { updatedAt: { lt: old }, failures: { lt: MAX_FAILURES } }] },
  })
}

function ipKey(ip: string): string {
  return 'ip:' + createHmac('sha256', process.env.NEXTAUTH_SECRET ?? '').update(ip).digest('hex')
}

async function ipWaitMinutes(ip: string): Promise<number | null> {
  const row = await prisma.loginAttempt.findUnique({ where: { email: ipKey(ip) } })
  if (!row?.lockedUntil || row.failures < IP_FAILURES || row.lockedUntil <= new Date()) return null
  return minutesUntil(row.lockedUntil)
}

async function countIpFailure(ip: string): Promise<void> {
  await prisma.$executeRaw`
    INSERT INTO "LoginAttempt" AS a ("email", "failures", "lockedUntil", "updatedAt")
    VALUES (${ipKey(ip)}, 1, now() AT TIME ZONE 'UTC' + make_interval(secs => ${IP_WINDOW_SECONDS}), now() AT TIME ZONE 'UTC')
    ON CONFLICT ("email") DO UPDATE SET
      "failures" = CASE WHEN a."lockedUntil" > now() AT TIME ZONE 'UTC' THEN a."failures" + 1 ELSE 1 END,
      "lockedUntil" = CASE WHEN a."lockedUntil" > now() AT TIME ZONE 'UTC' THEN a."lockedUntil" ELSE excluded."lockedUntil" END,
      "updatedAt" = now() AT TIME ZONE 'UTC'`
}

type LoginResult =
  | { status: 'ok'; user: { id: string; tokenVersion: number } }
  | { status: 'wrong' }
  | { status: 'wait'; minutes: number | null }

/** The answer must never show whether the email belongs to anyone. */
export async function logIn(typedEmail: string, password: string, ip: string | null): Promise<LoginResult> {
  const email = typedEmail.trim().toLowerCase()
  if (!/^[^\s@\0]+@[^\s@\0]+$/.test(email) || email.length > 254) return { status: 'wrong' }
  if (isTooLongForBcrypt(password)) return { status: 'wrong' }

  // This comes first on purpose: a read is safe to try again after a dropped connection. See lib/db.ts.
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, password: true, active: true, tokenVersion: true },
  })
  const ipMinutes = ip ? await ipWaitMinutes(ip) : null
  if (ipMinutes) return { status: 'wait', minutes: ipMinutes }
  const attempt = await startAttempt(email)
  if (!attempt.allowed) return { status: 'wait', minutes: attempt.minutes }

  const matches = await checkPassword(password, user?.password ?? null)
  if (!user || !matches || !user.active) {
    if (ip) await countIpFailure(ip)
    return { status: 'wrong' }
  }

  await clearAttempts(email)
  if (needsNewHash(user.password)) {
    await prisma.user.updateMany({
      where: { id: user.id, password: user.password },
      data: { password: await hashPassword(password) },
    })
  }
  return { status: 'ok', user: { id: user.id, tokenVersion: user.tokenVersion } }
}
