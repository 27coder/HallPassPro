import 'server-only'
import { Prisma, type Pass, type PassStatus, type Role } from '@prisma/client'
import { containing, utc, type Db } from './db'
import { NOT_CONFIRMED, OPEN_STATUSES, type Action, type ShownStatus } from './pass-rules'
import { isActiveHold } from './sanitize'
import { startOfToday } from './school-day'

// How this app reads and writes passes. The rules are in pass-rules.ts.

// A pass left open on an earlier day no longer counts as out. Its student can get
// a new one, and nobody has confirmed that they came back, so we don't say they did.

type Dated = Pick<Pass, 'status' | 'issuedAt' | 'closedAutomatically'>

/** The pass with the status it has today. Use it for every pass that is shown, counted or acted on. */
export function shownStatus(pass: Dated, today = startOfToday()): ShownStatus {
  const leftOpen = pass.closedAutomatically || (OPEN_STATUSES.includes(pass.status) && pass.issuedAt < today)
  return leftOpen ? NOT_CONFIRMED : pass.status
}

export const isFromEarlierDay = (pass: Pick<Pass, 'issuedAt'>) => pass.issuedAt < startOfToday()

/** For queries: open, and from today. */
export const openToday = () => ({ status: { in: OPEN_STATUSES }, issuedAt: { gte: startOfToday() } })

export const fromToday = () => ({ issuedAt: { gte: startOfToday() } })
export const beforeToday = () => ({ issuedAt: { lt: startOfToday() } })
export const NEWEST_FIRST = [{ issuedAt: 'desc' }, { id: 'desc' }] satisfies Prisma.PassOrderByWithRelationInput[]

/** For queries: passes that are shown with this status. Only right for passes from before today. */
export function olderWithStatus(status: ShownStatus): Prisma.PassWhereInput {
  const leftOpen = { OR: [{ closedAutomatically: true }, { status: { in: OPEN_STATUSES } }] }
  if (status === NOT_CONFIRMED) return leftOpen
  return { status, NOT: leftOpen }
}

/** Do this in the same transaction as creating the student's next pass. returnedAt stays empty. */
export async function closeLeftOpen(db: Db, studentId: string) {
  await db.pass.updateMany({
    where: { studentId, status: { in: OPEN_STATUSES }, ...beforeToday() },
    data: { status: 'returned', closedAutomatically: true },
  })
}

/** Which passes this person may see. */
export function visibleTo(user: { id: string; role: Role }): Prisma.PassWhereInput {
  if (user.role === 'admin') return {}
  return { OR: [{ teacherId: user.id }, { student: { teacherId: user.id } }] }
}

export function searchPasses(q: string): Prisma.PassWhereInput {
  const contains = containing(q)
  return { OR: [{ student: { name: contains } }, { teacher: { name: contains } }, { to: contains }, { fromRoom: contains }] }
}

export const PASS_FIELDS = {
  id: true,
  status: true,
  closedAutomatically: true,
  issuedAt: true,
  returnedAt: true,
  fromRoom: true,
  to: true,
  notes: true,
  maxDurationMin: true,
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
    createdAt: pass.issuedAt,
    startedAt: pass.issuedAt,
    outSince: pass.issuedAt,
    returnedAt: pass.returnedAt,
    limitMin: pass.maxDurationMin,
  }
}

/** What pass-rules.ts needs to know about a pass. */
export const ruleSubject = (pass: LoadedPass) => ({
  studentId: pass.studentId,
  status: shownStatus(pass),
  onHold: isActiveHold(pass.student),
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
  switch (action) {
    case 'return':
      return {
        data: { status: 'returned', returnedAt: new Date(), returnedById: user.id },
        log: 'pass_returned',
        details: `Confirmed ${pass.student.name} returned from ${pass.to} to Rm ${pass.fromRoom}`,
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
  const wasClosed = !OPEN_STATUSES.includes(pass.status)
  if (OPEN_STATUSES.includes(to)) {
    return { returnedAt: null, returnedById: null, ...(wasClosed && { issuedAt: now }) }
  }
  if (to !== 'returned') return {}
  // On an earlier day nobody noted when the student came back.
  return { returnedById: user.id, returnedAt: isFromEarlierDay(pass) ? null : now }
}

/** For lib/insights.ts: one row per pass, in the same words in all three apps. */
export function passRows(from: Date, to: Date) {
  const today = utc(startOfToday())
  const now = utc(new Date())
  return Prisma.sql`
    SELECT p.*,
      EXTRACT(EPOCH FROM p."returnedAt" - p.at) / 60 AS minutes,
      COALESCE(p."returnedAt", CASE
        WHEN p.shown = 'revoked' THEN p."overriddenAt"
        WHEN p.shown IN ('active', 'recalled') THEN ${now}
      END) - p.at >= p."maxDurationMin" * interval '1 minute' AS late
    FROM (
      SELECT "studentId", "teacherId", "to" AS place, "issuedAt" AS at, "returnedAt", "overriddenAt", "maxDurationMin",
        CASE
          WHEN "closedAutomatically" OR ("status" IN ('active', 'recalled') AND "issuedAt" < ${today})
          THEN 'not confirmed' ELSE "status"::text
        END AS shown
      FROM "Pass" WHERE "issuedAt" >= ${utc(from)} AND "issuedAt" < ${utc(to)}
    ) p`
}

export const STUDENT_TABLE = Prisma.sql`"Student"`

/** More averages for lib/insights.ts. Only STDA has them, for each part of the trip. */
export async function timing(_from: Date, _to: Date): Promise<{ label: string; minutes: number | null }[]> {
  return []
}
