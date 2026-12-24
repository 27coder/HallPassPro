import type { PassStatus, Role } from '@prisma/client'

// All pass rules are here. The screens use them too, so nothing in this file may
// import the database.

/** The same list as the index "Pass_one_open_per_student" in the first migration. */
export const OPEN_STATUSES: PassStatus[] = ['pending', 'in_transit_out', 'at_destination', 'returning', 'recalled']

/** The students who take up space at a desk: those who are there, and those on their way. */
export const TAKES_SPACE: PassStatus[] = ['in_transit_out', 'at_destination']

/** What a pass left open on an earlier day is shown as, and a request that nobody answered. Never stored. */
export const NOT_CONFIRMED = 'not confirmed'
export const NOT_ANSWERED = 'not answered'

export type ShownStatus = PassStatus | typeof NOT_CONFIRMED | typeof NOT_ANSWERED

export const STATUS_BADGES: Record<ShownStatus, string> = {
  pending: 'badge-pending',
  in_transit_out: 'badge-transit',
  at_destination: 'badge-arrived',
  returning: 'badge-returning',
  returned: 'badge-returned',
  denied: 'badge-denied',
  recalled: 'badge-recalled',
  'not confirmed': 'badge-neutral',
  'not answered': 'badge-neutral',
}

/** The pass is over, but not because the student came back. */
export const REFUSED_STATUS: PassStatus = 'denied'

/** How long a student may take to walk there, and to walk back. At the desk, its own limit counts. */
export const WALK_LIMIT_MIN = 3

type Rule = { roles: Role[]; from: PassStatus[]; to: PassStatus; wrongStatus: string }

/** What people do with a pass every day. Any teacher may act for any student. */
export const ACTIONS = {
  approve: {
    roles: ['teacher', 'admin'],
    from: ['pending'],
    to: 'in_transit_out',
    wrongStatus: 'This request was already answered.',
  },
  deny: {
    roles: ['teacher', 'admin'],
    from: ['pending'],
    to: 'denied',
    wrongStatus: 'This request was already answered.',
  },
  checkin: {
    roles: ['destination', 'admin'],
    from: ['in_transit_out'],
    to: 'at_destination',
    wrongStatus: 'This student is not on the way here any more.',
  },
  sendback: {
    roles: ['destination', 'admin'],
    from: ['at_destination', 'recalled'],
    to: 'returning',
    wrongStatus: 'This student is not checked in here any more.',
  },
  return: {
    roles: ['teacher', 'admin'],
    from: ['in_transit_out', 'at_destination', 'returning', 'recalled'],
    to: 'returned',
    wrongStatus: 'This pass is not active any more.',
  },
} satisfies Record<string, Rule>

export type Action = keyof typeof ACTIONS

/** What an admin may change a pass to, with a reason. */
export const OVERRIDES: Record<ShownStatus, PassStatus[]> = {
  pending: ['in_transit_out', 'denied'],
  in_transit_out: ['recalled', 'at_destination', 'returning', 'returned', 'denied'],
  at_destination: ['recalled', 'returning', 'returned', 'denied'],
  returning: ['returned', 'recalled', 'at_destination'],
  recalled: ['returned', 'returning', 'in_transit_out', 'at_destination', 'denied'],
  returned: ['in_transit_out'],
  denied: ['in_transit_out'],
  'not confirmed': ['returned'],
  'not answered': [],
}

export const OVERRIDE_LABELS: Record<PassStatus, string> = {
  pending: 'Set Back to Pending',
  in_transit_out: 'Force Approve (in transit)',
  at_destination: 'Force Check In at Destination',
  returning: 'Force Send Back (returning)',
  returned: 'Force Mark Returned',
  denied: 'Force Deny / Revoke',
  recalled: 'Recall Student (return now)',
}

type Actor = { id: string; role: Role; destinationId?: string | null }
type Subject = { studentId: string; status: ShownStatus; onHold: boolean; active: boolean; destinationId: string }

/** Why this person can't do this now, or null when they can. */
export function refusal(action: Action, user: Actor, pass: Subject): { message: string; status: 403 | 409 } | null {
  const rule: Rule = ACTIONS[action]
  if (!rule.roles.includes(user.role)) return { message: 'You are not allowed to do that.', status: 403 }
  if (user.role === 'destination' && pass.destinationId !== user.destinationId) {
    return { message: 'This pass is for a different destination.', status: 403 }
  }
  if (!(rule.from as string[]).includes(pass.status)) return { message: rule.wrongStatus, status: 409 }
  if (action === 'approve' && !pass.active) return { message: 'This student is deactivated.', status: 409 }
  if (action === 'approve' && pass.onHold) {
    return { message: 'This student is on hold. Only an admin can approve it, with Override and a reason.', status: 403 }
  }
  return null
}

type Timed = { status: string; startedAt: string | null; limitMin: number; to: string }

const LEGS: Record<string, (to: string) => string> = {
  in_transit_out: (to) => `walking to ${to}`,
  at_destination: (to) => `at ${to}`,
  returning: () => 'walking back to class',
}

/** For a student who takes too long on this part of the trip: since when, and the limit. */
export function overdue(pass: Timed, now: number): { minutes: number; limit: number; note: string } | null {
  const leg = LEGS[pass.status]
  if (!leg || !pass.startedAt) return null
  const minutes = Math.floor((now - Date.parse(pass.startedAt)) / 60_000)
  return minutes >= pass.limitMin ? { minutes, limit: pass.limitMin, note: leg(pass.to) } : null
}
