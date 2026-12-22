import 'server-only'
import type { Role } from '@prisma/client'
import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { NextResponse } from 'next/server'
import { authOptions, SESSION_MAX_AGE_SECONDS } from './auth'
import { prisma } from './db'

// The only place that decides who is logged in. Never read a role from the
// session token: it can be out of date. Always use the user returned here.

const userFields = {
  id: true,
  name: true,
  role: true,
  destinationId: true,
  active: true,
  tokenVersion: true,
} as const

async function loadUser() {
  const claims = (await getServerSession(authOptions))?.user
  if (!claims?.id || typeof claims.loginAt !== 'number') return { status: 401 as const }

  // maxAge alone is not a hard limit, because a session can be renewed.
  if (Date.now() - claims.loginAt > SESSION_MAX_AGE_SECONDS * 1000) return { status: 401 as const }

  let user
  try {
    user = await prisma.user.findUnique({ where: { id: claims.id }, select: userFields })
  } catch {
    console.error('Session check failed: the database did not answer')
    return { status: 503 as const }
  }

  if (!user || !user.active || user.tokenVersion !== claims.tokenVersion) return { status: 401 as const }
  return { status: 200 as const, user }
}

export type CurrentUser = Extract<Awaited<ReturnType<typeof loadUser>>, { status: 200 }>['user']
type Check = { user: CurrentUser; error?: undefined } | { user?: undefined; error: NextResponse }

/** For API routes: any logged-in user. */
export async function requireUser(): Promise<Check> {
  const result = await loadUser()
  if (result.status === 200) return { user: result.user }
  return {
    error:
      result.status === 401
        ? NextResponse.json({ error: 'Please log in again.' }, { status: 401 })
        : NextResponse.json({ error: 'The service is busy. Please try again.' }, { status: 503 }),
  }
}

/** For API routes: a logged-in user with one of these roles. */
export async function requireRole(...allowed: Role[]): Promise<Check> {
  const check = await requireUser()
  if (check.error || allowed.includes(check.user.role)) return check
  return { error: NextResponse.json({ error: 'You are not allowed to do that.' }, { status: 403 }) }
}

const homes: Record<Role, string> = {
  student: '/student',
  teacher: '/teacher',
  destination: '/destination',
  admin: '/admin',
}

/** For pages: the logged-in user, or a redirect to the login page. */
export async function requirePageUser(): Promise<CurrentUser> {
  const result = await loadUser()
  if (result.status === 503) throw new Error('The database did not answer')
  if (result.status === 401) redirect('/login')
  return result.user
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
