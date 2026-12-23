import type { PassStatus, Role } from '@prisma/client'

// All pass rules are here. The screens use them too, so nothing in this file may
// import the database.

/** The same list as the index "Pass_one_open_per_student" in the first migration. */
export const OPEN_STATUSES: PassStatus[] = ['active', 'recalled']

/** What a pass left open on an earlier day is shown as. Never stored. */
export const NOT_CONFIRMED = 'not confirmed'

export type ShownStatus = PassStatus | typeof NOT_CONFIRMED

export const STATUS_BADGES: Record<ShownStatus, string> = {
  active: 'badge-active',
  returned: 'badge-returned',
  recalled: 'badge-recalled',
  revoked: 'badge-revoked',
  'not confirmed': 'badge-neutral',
}

/** The pass is over, but not because the student came back. */
export const REFUSED_STATUS: PassStatus = 'revoked'

type Rule = { roles: Role[]; from: PassStatus[]; to: PassStatus; wrongStatus: string }

/** What people do with a pass every day. */
export const ACTIONS = {
  return: {
    roles: ['teacher', 'admin'],
    from: ['active', 'recalled'],
    to: 'returned',
    wrongStatus: 'This pass is not active any more.',
  },
} satisfies Record<string, Rule>

export type Action = keyof typeof ACTIONS

/** What an admin may change a pass to, with a reason. */
export const OVERRIDES: Record<ShownStatus, PassStatus[]> = {
  active: ['recalled', 'returned', 'revoked'],
  recalled: ['returned', 'revoked', 'active'],
  returned: ['active'],
  revoked: ['active'],
  'not confirmed': ['returned'],
}

export const OVERRIDE_LABELS: Record<PassStatus, string> = {
  recalled: 'Recall Active Pass (return now)',
  revoked: 'Revoke Pass',
  returned: 'Force Mark Returned',
  active: 'Re-activate Pass',
}

type Actor = { id: string; role: Role }
type Subject = { studentId: string; status: ShownStatus; onHold: boolean }

/** Why this person can't do this now, or null when they can. */
export function refusal(action: Action, user: Actor, pass: Subject): { message: string; status: 403 | 409 } | null {
  const rule: Rule = ACTIONS[action]
  if (!rule.roles.includes(user.role)) return { message: 'You are not allowed to do that.', status: 403 }
  if (!(rule.from as string[]).includes(pass.status)) return { message: rule.wrongStatus, status: 409 }
  return null
}

type Timed = { status: string; startedAt: string | null; limitMin: number }

/** For a student who has been out too long: since when, and the limit. */
export function overdue(pass: Timed, now: number): { minutes: number; limit: number; note: string } | null {
  if (pass.status !== 'active' || !pass.startedAt) return null
  const minutes = Math.floor((now - Date.parse(pass.startedAt)) / 60_000)
  return minutes >= pass.limitMin ? { minutes, limit: pass.limitMin, note: '' } : null
}
