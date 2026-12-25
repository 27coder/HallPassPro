import 'server-only'
import type { Role } from '@prisma/client'
import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { NextResponse } from 'next/server'
import type { z } from 'zod'
import { authOptions, loginSeconds } from './auth'
import { prisma } from './db'
import { hasEnded } from './ended-sessions'
import { isCrossSite } from './security/cross-site'
import { readJson } from './security/input'

// The only place that decides who is logged in. Never read a role from the
// session token: it can be out of date. Always use the user returned here.

const userFields = {
  id: true,
  name: true,
  room: true,
  role: true,
  destinationId: true,
  active: true,
  tokenVersion: true,
  mustChangePassword: true,
} as const

async function loadUser() {
  const claims = (await getServerSession(authOptions))?.user
  if (!claims?.id || !claims.sid || typeof claims.loginAt !== 'number') return { status: 401 as const }

  let user
  let ended
  try {
    ;[user, ended] = await Promise.all([
      prisma.user.findUnique({ where: { id: claims.id }, select: userFields }),
      hasEnded(claims.sid),
    ])
  } catch {
    console.error('Session check failed: the database did not answer')
    return { status: 503 as const }
  }

  if (!user || !user.active || ended || user.tokenVersion !== claims.tokenVersion) return { status: 401 as const }
  // The cookie's own age is not a limit: it can be renewed, and it is the same for everyone.
  if (Date.now() - claims.loginAt > loginSeconds(user.role) * 1000) return { status: 401 as const }
  return { status: 200 as const, user }
}

export type CurrentUser = Extract<Awaited<ReturnType<typeof loadUser>>, { status: 200 }>['user']
type Check = { user: CurrentUser; error?: undefined } | { user?: undefined; error: NextResponse }

const refuse = (message: string, status: number, extra = {}) => ({
  error: NextResponse.json({ error: message, ...extra }, { status }),
})

async function checkUser(): Promise<Check> {
  const result = await loadUser()
  if (result.status === 200) return { user: result.user }
  if (result.status === 401) return refuse('Please log in again.', 401)
  return refuse('The service is busy. Please try again.', 503)
}

/** For API routes that only read: any logged-in user. */
export async function requireUser(): Promise<Check> {
  const check = await checkUser()
  if (!check.user?.mustChangePassword) return check
  return refuse('Please change your password first.', 403, { mustChangePassword: true })
}

/** For API routes that only read: a logged-in user with one of these roles. */
export async function requireRole(...allowed: Role[]): Promise<Check> {
  const check = await requireUser()
  if (check.error || allowed.includes(check.user.role)) return check
  return refuse('You are not allowed to do that.', 403)
}

/** For every API route that changes something. Also refuses requests sent by other websites. */
export async function requireWrite(req: Request, ...allowed: Role[]): Promise<Check> {
  if (isCrossSite(req.headers)) return refuse('This request came from another website.', 403)
  return requireRole(...allowed)
}

type CheckWithBody<T> =
  | { user: CurrentUser; body: T; error?: undefined }
  | { user?: undefined; body?: undefined; error: NextResponse }

/**
 * The same, with the JSON that was sent. It looks the user up again once everything has arrived:
 * someone could send half a request, be deactivated, and send the other half later.
 */
export async function requireWriteWithBody<T>(
  req: Request,
  schema: z.ZodType<T>,
  allowed: Role[],
  most?: number,
): Promise<CheckWithBody<T>> {
  const before = await requireWrite(req, ...allowed)
  if (before.error) return before
  const { data, error } = await readJson(req, schema, most)
  if (error) return { error }
  const now = await requireRole(...allowed)
  return now.error ? now : { user: now.user, body: data }
}

/** Only for changing a password: the one thing a user with mustChangePassword may do. */
export async function requirePasswordWrite(req: Request): Promise<Check> {
  if (isCrossSite(req.headers)) return refuse('This request came from another website.', 403)
  return checkUser()
}

const homes: Record<Role, string> = {
  student: '/student',
  teacher: '/teacher',
  destination: '/destination',
  admin: '/admin',
}

/** Only for the password page. Every other page uses requirePageUser() or requirePageRole(). */
export async function requirePasswordPageUser(): Promise<CurrentUser> {
  const result = await loadUser()
  if (result.status === 503) throw new Error('The database did not answer')
  if (result.status === 401) redirect('/login')
  return result.user
}

/** For pages: the logged-in user, or a redirect to the login or password page. */
export async function requirePageUser(): Promise<CurrentUser> {
  const user = await requirePasswordPageUser()
  if (user.mustChangePassword) redirect('/account/password')
  return user
}

/** For role pages: anyone with another role is sent to their own page. */
export async function requirePageRole(role: Role): Promise<CurrentUser> {
  const user = await requirePageUser()
  if (user.role !== role) redirect(homes[user.role])
  return user
}

/** For / and /dashboard. */
export async function redirectToHome(): Promise<never> {
  redirect(homes[(await requirePageUser()).role])
}
