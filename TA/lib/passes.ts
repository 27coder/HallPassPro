import type { Pass, PassStatus } from '@prisma/client'
import { prisma } from './db'
import { startOfToday } from './school-day'

// A pass left open on an earlier day no longer counts as out. Its student can get
// a new one, and nobody has confirmed that they came back, so we don't say they did.

/** The same list as the index "Pass_one_open_per_student" in the first migration. */
export const OPEN_STATUSES: PassStatus[] = ['active', 'recalled']

/** What a pass that was left open is shown as. Never stored. */
export const NOT_CONFIRMED = 'not confirmed'

type Dated = Pick<Pass, 'status' | 'issuedAt' | 'closedAutomatically'>
type Shown<T> = Omit<T, 'status'> & { status: PassStatus | typeof NOT_CONFIRMED }

export const isOpen = (status: PassStatus) => OPEN_STATUSES.includes(status)

export const isFromEarlierDay = (pass: Pick<Pass, 'issuedAt'>, today = startOfToday()) => pass.issuedAt < today

/** For queries: open, and from today. */
export const openToday = () => ({ status: { in: OPEN_STATUSES }, issuedAt: { gte: startOfToday() } })

/** The pass with the status it has today. Use it for every pass that is shown, counted or acted on. */
export function asOfToday<T extends Dated>(pass: T, today = startOfToday()): Shown<T> {
  const leftOpen = pass.closedAutomatically || (isOpen(pass.status) && isFromEarlierDay(pass, today))
  return leftOpen ? { ...pass, status: NOT_CONFIRMED } : pass
}

/** Put this in the same transaction as creating the student's next pass. returnedAt stays empty. */
export function closeLeftOpen(studentId: string) {
  return prisma.pass.updateMany({
    where: { studentId, status: { in: OPEN_STATUSES }, issuedAt: { lt: startOfToday() } },
    data: { status: 'returned', closedAutomatically: true },
  })
}
