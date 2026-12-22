import type { Pass, PassStatus } from '@prisma/client'
import { prisma } from './db'
import { startOfToday } from './school-day'

// A pass left open on an earlier day no longer counts as out. Its student can get
// a new one, and nobody has confirmed that they came back, so we don't say they did.

/** The same list as the index "Pass_one_open_per_student" in the first migration. */
export const OPEN_STATUSES: PassStatus[] = [
  'pending',
  'in_transit_out',
  'at_destination',
  'returning',
  'recalled',
]

/** What a pass that was left open is shown as, and a request that nobody answered. Never stored. */
export const NOT_CONFIRMED = 'not confirmed'
export const NOT_ANSWERED = 'not answered'

type Dated = Pick<Pass, 'status' | 'createdAt' | 'closedAutomatically'>
type Shown<T> = Omit<T, 'status'> & { status: PassStatus | typeof NOT_CONFIRMED | typeof NOT_ANSWERED }

export const isOpen = (status: PassStatus) => OPEN_STATUSES.includes(status)

export const isFromEarlierDay = (pass: Pick<Pass, 'createdAt'>, today = startOfToday()) => pass.createdAt < today

/** For queries: open, and from today. */
export const openToday = () => ({ status: { in: OPEN_STATUSES }, createdAt: { gte: startOfToday() } })

/** The pass with the status it has today. Use it for every pass that is shown, counted or acted on. */
export function asOfToday<T extends Dated>(pass: T, today = startOfToday()): Shown<T> {
  const leftOpen = pass.closedAutomatically || (isOpen(pass.status) && isFromEarlierDay(pass, today))
  if (!leftOpen) return pass
  const wasRequest = pass.status === 'pending' || pass.status === 'denied'
  return { ...pass, status: wasRequest ? NOT_ANSWERED : NOT_CONFIRMED }
}

/**
 * Put these in the same transaction as creating the student's next pass. returnedAt and
 * deniedAt stay empty.
 */
export function closeLeftOpen(studentId: string) {
  const close = (from: PassStatus[], to: PassStatus) =>
    prisma.pass.updateMany({
      where: { studentId, status: { in: from }, createdAt: { lt: startOfToday() } },
      data: { status: to, closedAutomatically: true },
    })
  return [close(['pending'], 'denied'), close(OPEN_STATUSES, 'returned')]
}
