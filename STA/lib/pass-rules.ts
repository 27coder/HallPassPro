import type { PassStatus, Role } from '@prisma/client'

// All pass rules are here. The screens use them too, so nothing in this file may
// import the database.

/** The same list as the index "Pass_one_open_per_student" in the first migration. */
export const OPEN_STATUSES: PassStatus[] = ['pending', 'approved', 'recalled']

/** What a pass left open on an earlier day is shown as, and a request that nobody answered. Never stored. */
export const NOT_CONFIRMED = 'not confirmed'
export const NOT_ANSWERED = 'not answered'

export type ShownStatus = PassStatus | typeof NOT_CONFIRMED | typeof NOT_ANSWERED

export const STATUS_BADGES: Record<ShownStatus, string> = {
  pending: 'badge-pending',
  approved: 'badge-approved',
  denied: 'badge-denied',
  returned: 'badge-returned',
  recalled: 'badge-recalled',
  'not confirmed': 'badge-neutral',
  'not answered': 'badge-neutral',
}

/** The pass is over, but not because the student came back. */
export const REFUSED_STATUS: PassStatus = 'denied'

/** How long a student may be out. */
export const LIMIT_MIN = 10

type Rule = { roles: Role[]; from: PassStatus[]; to: PassStatus; wrongStatus: string }

/** What people do with a pass every day. Any teacher may act for any student. */
export const ACTIONS = {
  approve: {
    roles: ['teacher', 'admin'],
    from: ['pending'],
    to: 'approved',
    wrongStatus: 'This request was already answered.',
  },
  deny: {
    roles: ['teacher', 'admin'],
    from: ['pending'],
    to: 'denied',
    wrongStatus: 'This request was already answered.',
  },
  return: {
    roles: ['student', 'teacher', 'admin'],
    from: ['approved', 'recalled'],
    to: 'returned',
    wrongStatus: 'This pass is not active any more.',
  },
} satisfies Record<string, Rule>

export type Action = keyof typeof ACTIONS

/** What an admin may change a pass to, with a reason. */
export const OVERRIDES: Record<ShownStatus, PassStatus[]> = {
  pending: ['approved', 'denied'],
  approved: ['recalled', 'returned', 'denied'],
  recalled: ['returned', 'approved', 'denied'],
  returned: ['approved'],
  denied: ['approved'],
  'not confirmed': ['returned'],
  'not answered': [],
}

export const OVERRIDE_LABELS: Record<PassStatus, string> = {
  pending: 'Set Back to Pending',
  approved: 'Force Approve',
  denied: 'Force Deny / Revoke',
  recalled: 'Recall Active Pass (return now)',
  returned: 'Force Mark Returned',
}

type Actor = { id: string; role: Role }
type Subject = { studentId: string; status: ShownStatus; onHold: boolean; active: boolean }

/** Why this person can't do this now, or null when they can. */
export function refusal(action: Action, user: Actor, pass: Subject): { message: string; status: 403 | 409 } | null {
  const rule: Rule = ACTIONS[action]
  if (!rule.roles.includes(user.role) || (user.role === 'student' && pass.studentId !== user.id)) {
    return { message: 'You are not allowed to do that.', status: 403 }
  }
  if (!(rule.from as string[]).includes(pass.status)) return { message: rule.wrongStatus, status: 409 }

  // Only staff can see that a recalled student is really back.
  if (user.role === 'student' && pass.status === 'recalled') {
    return { message: 'This pass was recalled. A teacher or admin must confirm your return.', status: 403 }
  }
  if (action === 'approve' && !pass.active) return { message: 'This student is deactivated.', status: 409 }
  if (action === 'approve' && pass.onHold) {
    return { message: 'This student is on hold. Only an admin can approve it, with Override and a reason.', status: 403 }
  }
  return null
}

type Timed = { status: string; startedAt: string | null; limitMin: number }

/** For a student who has been out too long: since when, and the limit. */
export function overdue(pass: Timed, now: number): { minutes: number; limit: number; note: string } | null {
  if (pass.status !== 'approved' || !pass.startedAt) return null
  const minutes = Math.floor((now - Date.parse(pass.startedAt)) / 60_000)
  return minutes >= pass.limitMin ? { minutes, limit: pass.limitMin, note: '' } : null
}
