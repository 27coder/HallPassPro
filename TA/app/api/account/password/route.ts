import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/db'
import { refuse } from '@/lib/respond'
import { DEMO_LOGIN_FIXED, isDemoLogin } from '@/lib/security/demo'
import { readJson, text } from '@/lib/security/input'
import { clearAttempts, ownCounter, startAttempt, undoAttempt, warnAbout } from '@/lib/security/login'
import { BUSY, loginMessage, waitCode } from '@/lib/security/login-message'
import { checkPassword, hashPassword, isTooLongForBcrypt, passwordProblem } from '@/lib/security/passwords'
import { TooBusy } from '@/lib/security/one-at-a-time'
import { requirePasswordWrite } from '@/lib/session'

const Body = z.object({ currentPassword: text('Current password').optional(), newPassword: text('New password') })

export async function POST(req: NextRequest) {
  const { user, error } = await requirePasswordWrite(req)
  if (error) return error
  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody

  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { email: true, name: true, role: true, password: true, mustChangePassword: true },
  })
  if (!account) return refuse('Please log in again.', 401)
  if (isDemoLogin(account.email)) return refuse(DEMO_LOGIN_FIXED, 403)

  const problem = passwordProblem(body.newPassword, account)
  if (problem) return refuse(problem)

  // The same limit as the login page, so a borrowed screen can't be used to guess. It has its own
  // count: someone who is logged in can change their password, also while others try to guess it.
  const attempt = await startAttempt(ownCounter(user.id))
  if (!attempt.allowed) return refuse(loginMessage(waitCode(attempt.minutes)), 429)
  // With a one-time password, they typed it a moment ago to get here. Making one ends all older logins.
  const current = account.mustChangePassword ? null : (body.currentPassword ?? '')
  let password: string | false
  let isSame
  try {
    const isRight =
      current === null || (!isTooLongForBcrypt(current) && (await checkPassword(current, account.password, true)))
    isSame =
      current === null ? await checkPassword(body.newPassword, account.password, true) : body.newPassword === current
    password = isRight && (isSame ? account.password : await hashPassword(body.newPassword))
  } catch (error) {
    if (!(error instanceof TooBusy)) throw error
    await undoAttempt(ownCounter(user.id))
    return refuse(loginMessage(BUSY), 503)
  }
  if (!password) {
    warnAbout(attempt.failures)
    return refuse('Your current password is not right.')
  }
  await clearAttempts(ownCounter(user.id))
  if (isSame) return refuse('The new password must be different.')

  const changed = await prisma.$transaction(async (tx) => {
    // Raising tokenVersion ends every login this user has.
    const { count } = await tx.user.updateMany({
      where: { id: user.id, tokenVersion: user.tokenVersion },
      data: { password, mustChangePassword: false, passwordExpiresAt: null, tokenVersion: { increment: 1 } },
    })
    if (count === 0) return false
    await tx.auditLog.create({
      data: { action: 'password_changed', actorId: user.id, targetId: user.id, details: 'Changed their own password' },
    })
    return true
  })
  if (!changed) return refuse('Please log in again.', 401)

  // The page logs in again with it.
  return NextResponse.json({ message: 'Password changed', email: account.email })
}
