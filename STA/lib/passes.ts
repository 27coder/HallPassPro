import 'server-only'
import { Prisma, type Pass, type PassStatus, type Role } from '@prisma/client'
import { containing, utc, type Db } from './db'
import { LIMIT_MIN, NOT_ANSWERED, NOT_CONFIRMED, OPEN_STATUSES, type Action, type ShownStatus } from './pass-rules'
import { isActiveHold } from './sanitize'
import { startOfToday } from './school-day'

// How this app reads and writes passes. The rules are in pass-rules.ts.

// A pass left open on an earlier day no longer counts as out. Its student can get
// a new one, and nobody has confirmed that they came back, so we don't say they did.

type Dated = Pick<Pass, 'status' | 'createdAt' | 'closedAutomatically'>

/** The pass with the status it has today. Use it for every pass that is shown, counted or acted on. */
export function shownStatus(pass: Dated, today = startOfToday()): ShownStatus {
  const leftOpen = pass.closedAutomatically || (OPEN_STATUSES.includes(pass.status) && pass.createdAt < today)
  if (!leftOpen) return pass.status
  return pass.status === 'pending' || pass.status === 'denied' ? NOT_ANSWERED : NOT_CONFIRMED
}

export const isFromEarlierDay = (pass: Pick<Pass, 'createdAt'>) => pass.createdAt < startOfToday()

/** For queries: open, and from today. */
export const openToday = () => ({ status: { in: OPEN_STATUSES }, createdAt: { gte: startOfToday() } })

export const fromToday = () => ({ createdAt: { gte: startOfToday() } })
export const beforeToday = () => ({ createdAt: { lt: startOfToday() } })
export const NEWEST_FIRST = [{ createdAt: 'desc' }, { id: 'desc' }] satisfies Prisma.PassOrderByWithRelationInput[]

/** For queries: passes that are shown with this status. Only right for passes from before today. */
export function olderWithStatus(status: ShownStatus): Prisma.PassWhereInput {
  const leftOpen = { OR: [{ closedAutomatically: true }, { status: { in: OPEN_STATUSES } }] }
  const request = { status: { in: ['pending', 'denied'] as PassStatus[] } }
  if (status === NOT_ANSWERED) return { AND: [leftOpen, request] }
  if (status === NOT_CONFIRMED) return { AND: [leftOpen, { NOT: request }] }
  return { status, NOT: leftOpen }
}

/** Do this in the same transaction as creating the student's next pass. returnedAt and deniedAt stay empty. */
export async function closeLeftOpen(db: Db, studentId: string) {
  const close = (from: PassStatus[], to: PassStatus) =>
    db.pass.updateMany({
      where: { studentId, status: { in: from }, ...beforeToday() },
      data: { status: to, closedAutomatically: true },
    })
  await close(['pending'], 'denied')
  await close(OPEN_STATUSES, 'returned')
}

/** Which passes this person may see. A teacher sees the requests that were sent to them. */
export function visibleTo(user: { id: string; role: Role }): Prisma.PassWhereInput {
  switch (user.role) {
    case 'admin':
      return {}
    case 'teacher':
      return { teacherId: user.id }
    case 'student':
      return { studentId: user.id }
  }
}

export function searchPasses(q: string): Prisma.PassWhereInput {
  const contains = containing(q)
  return { OR: [{ student: { name: contains } }, { teacher: { name: contains } }, { to: contains }, { fromRoom: contains }] }
}

export const PASS_FIELDS = {
  id: true,
  status: true,
  closedAutomatically: true,
  createdAt: true,
  approvedAt: true,
  returnedAt: true,
  fromRoom: true,
  to: true,
  notes: true,
  overrideReason: true,
  studentId: true,
  student: { select: { name: true, active: true, isOnHold: true, holdUntil: true } },
  teacher: { select: { id: true, name: true } },
} satisfies Prisma.PassSelect

type LoadedPass = Prisma.PassGetPayload<{ select: typeof PASS_FIELDS }>

/** What the screens get. Dates arrive there as text. */
export function passView(pass: LoadedPass, _user: { role: Role }, today = startOfToday()) {
  return {
    id: pass.id,
    status: shownStatus(pass, today),
    student: { name: pass.student.name, onHold: isActiveHold(pass.student) },
    teacher: pass.teacher,
    fromRoom: pass.fromRoom,
    to: pass.to,
    notes: pass.notes,
    deskNote: null as string | null, // only STDA has desks
    overrideReason: pass.overrideReason,
    createdAt: pass.createdAt,
    startedAt: pass.approvedAt,
    outSince: pass.approvedAt,
    returnedAt: pass.returnedAt,
    limitMin: LIMIT_MIN,
  }
}

/** For lib/students.ts: the open pass of a student that a teacher searched for. */
export const FOUND_PASS_FIELDS = {
  id: true,
  status: true,
  closedAutomatically: true,
  createdAt: true,
  fromRoom: true,
  to: true,
} satisfies Prisma.PassSelect

/** Where to is only there for a request, because the teacher has to answer it. Otherwise only that the student is out. */
export function foundPass(pass: Prisma.PassGetPayload<{ select: typeof FOUND_PASS_FIELDS }>) {
  const status = shownStatus(pass)
  return { id: pass.id, status: status === 'pending' ? 'pending' : 'out', request: status === 'pending' ? `Rm ${pass.fromRoom} → ${pass.to}` : null }
}

/** What pass-rules.ts needs to know about a pass. */
export const ruleSubject = (pass: LoadedPass) => ({
  studentId: pass.studentId,
  status: shownStatus(pass),
  onHold: isActiveHold(pass.student),
  active: pass.student.active,
})

/** One more look before an action is saved. Only STDA needs it, for the space at the desk. */
export async function checkFirst(_db: Db, _action: Action, _pass: LoadedPass): Promise<string | null> {
  return null
}

/** What each everyday action writes, and its line in the audit log. */
export function actionChange(
  action: Action,
  pass: LoadedPass,
  user: { id: string; role: Role },
  _note: string,
): { data: Prisma.PassUncheckedUpdateManyInput; log: string; details: string } {
  const now = new Date()
  const { name } = pass.student
  const route = `Rm ${pass.fromRoom} → ${pass.to}`
  // The teacher who answers is the one the student is with.
  const teacherId = user.role === 'teacher' ? user.id : pass.teacher?.id
  switch (action) {
    case 'approve':
      return {
        data: { status: 'approved', approvedAt: now, approvedById: user.id, teacherId },
        log: 'pass_approved',
        details: `Approved pass for ${name} (${route})`,
      }
    case 'deny':
      return {
        data: { status: 'denied', deniedAt: now, deniedById: user.id, teacherId },
        log: 'pass_denied',
        details: `Denied pass for ${name} (${route})`,
      }
    case 'return':
      return {
        data: { status: 'returned', returnedAt: now, returnedById: user.id },
        log: 'pass_returned',
        details: `Marked ${name} returned from ${pass.to}`,
      }
  }
}

/** What an override writes. Opening a closed pass again starts its timer again. */
export function overrideChange(
  pass: LoadedPass,
  to: PassStatus,
  user: { id: string },
): Prisma.PassUncheckedUpdateManyInput {
  const now = new Date()
  if (OPEN_STATUSES.includes(to)) {
    const starts = !OPEN_STATUSES.includes(pass.status) || pass.status === 'pending' || !pass.approvedAt
    return {
      returnedAt: null,
      returnedById: null,
      deniedAt: null,
      deniedById: null,
      ...(starts && { approvedAt: now, approvedById: user.id }),
    }
  }
  if (to === 'denied') return { deniedAt: now, deniedById: user.id }
  // On an earlier day nobody noted when the student came back.
  return { returnedById: user.id, returnedAt: isFromEarlierDay(pass) ? null : now }
}

/** For lib/insights.ts: one row per pass, in the same words in all three apps. */
export function passRows(from: Date, to: Date) {
  const today = utc(startOfToday())
  const now = utc(new Date())
  return Prisma.sql`
    SELECT p.*,
      EXTRACT(EPOCH FROM p."returnedAt" - p."approvedAt") / 60 AS minutes,
      COALESCE(p."returnedAt", p."deniedAt", CASE WHEN p.shown IN ('approved', 'recalled') THEN ${now} END)
        - p."approvedAt" >= ${LIMIT_MIN} * interval '1 minute' AS late
    FROM (
      SELECT "studentId", "teacherId", "to" AS place, "createdAt" AS at, "approvedAt", "returnedAt", "deniedAt", "overriddenAt",
        CASE
          WHEN "closedAutomatically" OR ("status" IN ('pending', 'approved', 'recalled') AND "createdAt" < ${today})
          THEN CASE WHEN "status" IN ('pending', 'denied') THEN 'not answered' ELSE 'not confirmed' END
          ELSE "status"::text
        END AS shown
      FROM "Pass" WHERE "createdAt" >= ${utc(from)} AND "createdAt" < ${utc(to)}
    ) p`
}

export const STUDENT_TABLE = Prisma.sql`"User"`

/** More averages for lib/insights.ts. Only STDA has them, for each part of the trip. */
export async function timing(_from: Date, _to: Date): Promise<{ label: string; minutes: number | null }[]> {
  return []
}
