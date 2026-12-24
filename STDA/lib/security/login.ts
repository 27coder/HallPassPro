import 'server-only'
import { createHmac } from 'crypto'
import { prisma } from '../db'
import { FREE_FAILURES, LOCK_STEPS, MAX_FAILURES } from './lockout'
import { isForbiddenDemoLogin } from './demo'
import { knownDevice, rememberDevice } from './known-device'
import { checkPassword, hashPassword, isTooLongForBcrypt, needsNewHash } from './passwords'

// LoginAttempt has four kinds of row:
// - an email: wrong passwords in a row for it, whether or not that user exists.
// - "device:", an id and a random name: the same, for a browser where that person has logged in before.
// - "user:" and an id: the same, on the page where someone changes their own password.
// - "ip:" and a scrambled address: wrong passwords from there. lockedUntil is when that count starts again.

// Generous, because a whole school usually shares one address.
const IP_FAILURES = 300
const IP_WINDOW_SECONDS = 10 * 60
const DAY = 24 * 60 * 60 * 1000
const KEEP_DAYS = 30

/** docs/deploy.md explains how to get a message when this is in the log. */
const ALERT = 'Login alert:'

/** minutes is null when only an admin can unlock it. */
export type Attempt = { allowed: true; failures: number } | { allowed: false; minutes: number | null }

const minutesUntil = (date: Date) => Math.max(1, Math.ceil((date.getTime() - Date.now()) / 60_000))

/**
 * Call before checking a password. It counts the try as a failure first, in one
 * database operation, so many guesses at once can't slip through. clearAttempts()
 * takes it back when the password was right.
 */
export async function startAttempt(email: string): Promise<Attempt> {
  const counted = await prisma.$queryRaw<{ failures: number }[]>`
    INSERT INTO "LoginAttempt" AS a ("email", "failures", "updatedAt")
    VALUES (${email}, 1, now() AT TIME ZONE 'UTC')
    ON CONFLICT ("email") DO UPDATE SET
      "failures" = a."failures" + 1,
      "lockedUntil" = now() AT TIME ZONE 'UTC'
        + make_interval(secs => (${LOCK_STEPS}::int[])[a."failures" + 1]),
      "updatedAt" = now() AT TIME ZONE 'UTC'
    WHERE a."failures" < ${MAX_FAILURES}
      AND (a."lockedUntil" IS NULL OR a."lockedUntil" <= now() AT TIME ZONE 'UTC')
    RETURNING "failures"`
  if (counted.length > 0) return { allowed: true, failures: counted[0].failures }

  const row = await prisma.loginAttempt.findUnique({ where: { email } })
  if (row && row.failures >= MAX_FAILURES) return { allowed: false, minutes: null }
  return { allowed: false, minutes: minutesUntil(row?.lockedUntil ?? new Date()) }
}

/** For the page where someone changes their own password. */
export const ownCounter = (id: string) => `user:${id}`
const deviceCounter = (id: string, device: string) => `device:${id}:${device}`

/** All rows that can make this person wait. For an admin who unlocks them. */
export const countersOf = ({ id, email }: { id: string; email: string }) => ({
  OR: [{ email: { in: [email, ownCounter(id)] } }, { email: { startsWith: deviceCounter(id, '') } }],
})

/** Once when the waiting starts, and once when only an admin can help. Never log who it is. */
export function warnAbout(failures: number): void {
  if (failures !== FREE_FAILURES && failures !== MAX_FAILURES) return
  console.warn(`${ALERT} ${failures} wrong passwords in a row for one login`)
}

/** Also forgets old rows: a few wrong passwords after a day, and more of them after a month. */
export async function clearAttempts(email: string): Promise<void> {
  const before = (days: number) => ({ lt: new Date(Date.now() - days * DAY) })
  await prisma.loginAttempt.deleteMany({
    where: {
      OR: [
        { email },
        { updatedAt: before(1), failures: { lt: FREE_FAILURES } },
        { updatedAt: before(1), email: { startsWith: 'ip:' } },
        { updatedAt: before(KEEP_DAYS), failures: { lt: MAX_FAILURES } },
      ],
    },
  })
}

function ipKey(ip: string): string {
  return 'ip:' + createHmac('sha256', process.env.NEXTAUTH_SECRET ?? '').update(ip).digest('hex')
}

/** Counts the try as a wrong password first, like startAttempt(). Minutes to wait, or null to go on. */
async function startIpAttempt(ip: string): Promise<number | null> {
  const [row] = await prisma.$queryRaw<{ failures: number }[]>`
    INSERT INTO "LoginAttempt" AS a ("email", "failures", "lockedUntil", "updatedAt")
    VALUES (${ipKey(ip)}, 1, now() AT TIME ZONE 'UTC' + make_interval(secs => ${IP_WINDOW_SECONDS}), now() AT TIME ZONE 'UTC')
    ON CONFLICT ("email") DO UPDATE SET
      "failures" = CASE WHEN a."lockedUntil" > now() AT TIME ZONE 'UTC' THEN a."failures" + 1 ELSE 1 END,
      "lockedUntil" = CASE WHEN a."lockedUntil" > now() AT TIME ZONE 'UTC' THEN a."lockedUntil" ELSE excluded."lockedUntil" END,
      "updatedAt" = now() AT TIME ZONE 'UTC'
    WHERE a."failures" < ${IP_FAILURES} OR a."lockedUntil" <= now() AT TIME ZONE 'UTC'
    RETURNING "failures"`
  if (row) {
    // Nobody else tells the owners of the app that this is going on. Never log the address itself.
    if (row.failures === IP_FAILURES) console.warn(`${ALERT} ${IP_FAILURES} wrong passwords from one address`)
    return null
  }
  const full = await prisma.loginAttempt.findUnique({ where: { email: ipKey(ip) } })
  return minutesUntil(full?.lockedUntil ?? new Date())
}

/** The password was right after all, or was never checked. */
export async function undoAttempt(counter: string): Promise<void> {
  await prisma.loginAttempt.updateMany({
    where: { email: counter, failures: { gt: 0 } },
    data: { failures: { decrement: 1 }, ...(!counter.startsWith('ip:') && { lockedUntil: null }) },
  })
  // A row that counts nothing only takes up space.
  await prisma.loginAttempt.deleteMany({ where: { email: counter, failures: { lte: 0 } } })
}

type LoginResult =
  | { status: 'ok'; user: { id: string; tokenVersion: number } }
  | { status: 'wrong' }
  | { status: 'expired' }
  | { status: 'wait'; minutes: number | null }

/** The answer must never show whether the email belongs to anyone. */
export async function logIn(typedEmail: string, password: string, ip: string | null): Promise<LoginResult> {
  const email = typedEmail.trim().toLowerCase()
  if (!/^[^\s@\0]+@[^\s@\0]+$/.test(email) || email.length > 254) return { status: 'wrong' }
  if (isTooLongForBcrypt(password)) return { status: 'wrong' }

  // This comes first on purpose: a read is safe to try again after a dropped connection. See lib/db.ts.
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, password: true, role: true, active: true, tokenVersion: true, passwordExpiresAt: true },
  })

  // A browser where this person has logged in before has its own count. Neither strangers nor the
  // rest of the school's network can use it up.
  const device = user && (await knownDevice(user))
  let counter = device && user ? deviceCounter(user.id, device) : email
  let attempt = device ? await startAttempt(counter) : null
  if (!attempt || (!attempt.allowed && attempt.minutes === null)) {
    counter = email
    const ipMinutes = ip ? await startIpAttempt(ip) : null
    if (ipMinutes) return { status: 'wait', minutes: ipMinutes }
    attempt = await startAttempt(counter)
  } else {
    ip = null
  }
  if (!attempt.allowed) return { status: 'wait', minutes: attempt.minutes }

  let matches
  try {
    matches = await checkPassword(password, user?.password ?? null, counter !== email)
  } catch (error) {
    // Too many at once. That is nobody's wrong password, but it still counts for the address.
    await undoAttempt(counter)
    throw error
  }
  if (!user || !matches || !user.active || isForbiddenDemoLogin(email)) {
    warnAbout(attempt.failures)
    return { status: 'wrong' }
  }

  if (ip) await undoAttempt(ipKey(ip))
  await clearAttempts(counter)
  if (user.passwordExpiresAt && user.passwordExpiresAt <= new Date()) return { status: 'expired' }
  if (needsNewHash(user.password)) {
    await prisma.user.updateMany({
      where: { id: user.id, password: user.password },
      data: { password: await hashPassword(password) },
    })
  }
  await rememberDevice(user)
  if (user.role === 'admin') console.info(`${ALERT} admin ${user.id} logged in`)
  return { status: 'ok', user: { id: user.id, tokenVersion: user.tokenVersion } }
}
