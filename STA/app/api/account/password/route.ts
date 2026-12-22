import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/db'
import { readJson, text } from '@/lib/security/input'
import { clearAttempts, startAttempt } from '@/lib/security/login'
import { loginMessage, waitCode } from '@/lib/security/login-message'
import { checkPassword, hashPassword, isTooLongForBcrypt, passwordProblem } from '@/lib/security/passwords'
import { requirePasswordWrite } from '@/lib/session'

const Body = z.object({ currentPassword: text('Current password'), newPassword: text('New password') })

const refuse = (message: string, status = 400) => NextResponse.json({ error: message }, { status })

export async function POST(req: NextRequest) {
  const { user, error } = await requirePasswordWrite(req)
  if (error) return error
  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody

  // The demo logins are public. One visitor must not lock out the others.
  if (process.env.DEMO_MODE === 'true') return refuse('Passwords cannot be changed in the demo.', 403)

  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { email: true, name: true, role: true, password: true },
  })
  if (!account) return refuse('Please log in again.', 401)

  const problem = passwordProblem(body.newPassword, account)
  if (problem) return refuse(problem)

  // The same limit as the login page, so a borrowed screen can't be used to guess.
  const attempt = await startAttempt(account.email)
  if (!attempt.allowed) return refuse(loginMessage(waitCode(attempt.minutes)), 429)
  const isRight =
    !isTooLongForBcrypt(body.currentPassword) && (await checkPassword(body.currentPassword, account.password))
  if (!isRight) return refuse('Your current password is not right.')
  await clearAttempts(account.email)
  if (body.newPassword === body.currentPassword) return refuse('The new password must be different.')

  const password = await hashPassword(body.newPassword)
  const changed = await prisma.$transaction(async (tx) => {
    // Raising tokenVersion ends every login this user has.
    const { count } = await tx.user.updateMany({
      where: { id: user.id, tokenVersion: user.tokenVersion },
      data: { password, mustChangePassword: false, tokenVersion: { increment: 1 } },
    })
    if (count === 0) return false
    await tx.auditLog.create({
      data: { action: 'password_changed', actorId: user.id, targetId: user.id, details: 'Changed their own password' },
    })
    return true
  })
  if (!changed) return refuse('Please log in again.', 401)

  return NextResponse.json({ message: 'Password changed' })
}
