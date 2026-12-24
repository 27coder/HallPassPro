import 'server-only'
import { Prisma, type Pass, type PassStatus, type Role } from '@prisma/client'
import { containing, prisma, utc, type Db } from './db'
import {
  NOT_ANSWERED,
  NOT_CONFIRMED,
  OPEN_STATUSES,
  TAKES_SPACE,
  WALK_LIMIT_MIN,
  type Action,
  type ShownStatus,
} from './pass-rules'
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

type Viewer = { id: string; role: Role; destinationId?: string | null }

/**
 * Which passes this person may see. A teacher sees the requests that were sent to them. A desk
 * sees the students who were sent to it, but no requests that are still open or were denied.
 */
export function visibleTo(user: Viewer): Prisma.PassWhereInput {
  switch (user.role) {
    case 'admin':
      return {}
    case 'teacher':
      return { teacherId: user.id }
    case 'student':
      return { studentId: user.id }
    case 'destination':
      return { destinationId: user.destinationId ?? 'none', status: { notIn: ['pending', 'denied'] } }
  }
}

export function searchPasses(q: string): Prisma.PassWhereInput {
  const contains = containing(q)
  return { OR: [{ student: { name: contains } }, { teacher: { name: contains } }, { destination: { name: contains } }, { fromRoom: contains }] }
}

export const PASS_FIELDS = {
  id: true,
  status: true,
  closedAutomatically: true,
  createdAt: true,
  approvedAt: true,
  arrivedAt: true,
  departedDestAt: true,
  returnedAt: true,
  fromRoom: true,
  notes: true,
  destinationNote: true,
  destinationId: true,
  destination: { select: { name: true, room: true, maxVisitMin: true } },
  overrideReason: true,
  studentId: true,
  student: { select: { name: true, active: true, isOnHold: true, holdUntil: true } },
  teacher: { select: { id: true, name: true } },
} satisfies Prisma.PassSelect

type LoadedPass = Prisma.PassGetPayload<{ select: typeof PASS_FIELDS }>

/** When the student began the part of the trip that they are on now. */
function legStart(pass: LoadedPass): Date | null {
  switch (pass.status) {
    case 'pending':
    case 'denied':
      return null
    case 'in_transit_out':
      return pass.approvedAt
    case 'at_destination':
      return pass.arrivedAt
    default:
      return pass.departedDestAt ?? pass.arrivedAt ?? pass.approvedAt
  }
}

/** What the screens get. Dates arrive there as text. */
export function passView(pass: LoadedPass, user: { role: Role }, today = startOfToday()) {
  const isDesk = user.role === 'destination'
  return {
    id: pass.id,
    status: shownStatus(pass, today),
    student: { name: pass.student.name, onHold: !isDesk && isActiveHold(pass.student) },
    teacher: pass.teacher,
    fromRoom: pass.fromRoom,
    to: pass.destination.name,
    toRoom: pass.destination.room,
    notes: pass.notes,
    deskNote: pass.destinationNote,
    overrideReason: isDesk ? null : pass.overrideReason,
    createdAt: pass.createdAt,
    startedAt: legStart(pass),
    outSince: pass.approvedAt,
    returnedAt: pass.returnedAt,
    limitMin: pass.status === 'at_destination' ? pass.destination.maxVisitMin : WALK_LIMIT_MIN,
  }
}

/** For lib/students.ts: the open pass of a student that a teacher searched for. */
export const FOUND_PASS_FIELDS = {
  id: true,
  status: true,
  closedAutomatically: true,
  createdAt: true,
  fromRoom: true,
  destination: { select: { name: true } },
} satisfies Prisma.PassSelect

/** Where to is only there for a request, because the teacher has to answer it. Otherwise only that the student is out. */
export function foundPass(pass: Prisma.PassGetPayload<{ select: typeof FOUND_PASS_FIELDS }>) {
  const status = shownStatus(pass)
  return { id: pass.id, status: status === 'pending' ? 'pending' : 'out', request: status === 'pending' ? `Rm ${pass.fromRoom} → ${pass.destination.name}` : null }
}

/** What pass-rules.ts needs to know about a pass. */
export const ruleSubject = (pass: LoadedPass) => ({
  studentId: pass.studentId,
  status: shownStatus(pass),
  onHold: isActiveHold(pass.student),
  active: pass.student.active,
  destinationId: pass.destinationId,
})

/** One more look before an action is saved: is there still space at the desk? */
export async function checkFirst(db: Db, action: Action, pass: LoadedPass): Promise<string | null> {
  if (action !== 'approve') return null
  // Two teachers could give away the last space at the same moment. This makes the second one wait.
  await db.$queryRaw`SELECT "id" FROM "Destination" WHERE "id" = ${pass.destinationId} FOR UPDATE`
  const desk = await db.destination.findUnique({
    where: { id: pass.destinationId },
    include: { _count: { select: { passes: { where: { ...openToday(), status: { in: TAKES_SPACE } } } } } },
  })
  return desk ? noSpace(desk, desk._count.passes) : 'That destination is gone.'
}

/** Why nobody can go there now, or null when there is space. */
export function noSpace(
  desk: { name: string; active: boolean; isOpen: boolean; capacity: number },
  occupancy: number,
): string | null {
  if (!desk.active || !desk.isOpen) return `${desk.name} is currently closed.`
  if (occupancy >= desk.capacity) return `${desk.name} is at full capacity (${occupancy}/${desk.capacity}).`
  return null
}

/** What each everyday action writes, and its line in the audit log. */
export function actionChange(
  action: Action,
  pass: LoadedPass,
  user: { id: string; role: Role },
  note: string,
): { data: Prisma.PassUncheckedUpdateManyInput; log: string; details: string } {
  const now = new Date()
  const { name } = pass.student
  const desk = pass.destination.name
  const route = `Rm ${pass.fromRoom} → ${desk}`
  // The teacher who answers is the one the student is with.
  const teacherId = user.role === 'teacher' ? user.id : pass.teacher?.id
  switch (action) {
    case 'approve':
      return {
        data: { status: 'in_transit_out', approvedAt: now, approvedById: user.id, teacherId },
        log: 'pass_approved',
        details: `Approved pass for ${name} (${route})`,
      }
    case 'deny':
      return {
        data: { status: 'denied', deniedAt: now, deniedById: user.id, teacherId },
        log: 'pass_denied',
        details: `Denied pass for ${name} (${route})`,
      }
    case 'checkin':
      return { data: { status: 'at_destination', arrivedAt: now }, log: 'dest_checkin', details: `${name} checked in at ${desk}` }
    case 'sendback':
      return {
        data: { status: 'returning', departedDestAt: now, ...(note && { destinationNote: note }) },
        log: 'dest_sendback',
        details: `${name} left ${desk}, returning to Rm ${pass.fromRoom}`,
      }
    case 'return':
      return {
        data: { status: 'returned', returnedAt: now, returnedById: user.id },
        log: 'pass_returned',
        details: `Marked ${name} returned from ${desk}`,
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
      // Forget the parts of the trip that come after this one.
      ...(to === 'in_transit_out' && { arrivedAt: null, departedDestAt: null }),
      ...(to === 'at_destination' && { arrivedAt: pass.arrivedAt ?? now, departedDestAt: null }),
      ...(to === 'returning' && { departedDestAt: now }),
    }
  }
  if (to === 'denied') return { deniedAt: now, deniedById: user.id }
  // On an earlier day nobody noted when the student came back.
  return { returnedById: user.id, returnedAt: isFromEarlierDay(pass) ? null : now }
}

const minutes = (from: Prisma.Sql, to: Prisma.Sql) => Prisma.sql`EXTRACT(EPOCH FROM ${to} - ${from}) / 60`

/** For lib/insights.ts: one row per pass, in the same words in all three apps. */
export function passRows(from: Date, to: Date) {
  const today = utc(startOfToday())
  const now = utc(new Date())
  // A part of the trip that isn't over yet counts up to now.
  const nowIf = (status: PassStatus) => Prisma.sql`CASE WHEN p.shown = ${status} THEN ${now} END`
  const walk = Prisma.sql`${WALK_LIMIT_MIN} * interval '1 minute'`
  return Prisma.sql`
    SELECT p.*,
      ${minutes(Prisma.sql`p."approvedAt"`, Prisma.sql`p."returnedAt"`)} AS minutes,
      (COALESCE(p."arrivedAt", p."departedDestAt", p."returnedAt", p."deniedAt", ${nowIf('in_transit_out')}) - p."approvedAt" >= ${walk})
        IS TRUE
      OR (COALESCE(p."departedDestAt", p."returnedAt", p."deniedAt", ${nowIf('at_destination')}) - p."arrivedAt"
        >= p."maxVisitMin" * interval '1 minute') IS TRUE
      OR (COALESCE(p."returnedAt", p."deniedAt", ${nowIf('returning')}) - p."departedDestAt" >= ${walk}) IS TRUE AS late
    FROM (
      SELECT "studentId", "teacherId", d."name" AS place, "createdAt" AS at, "approvedAt", "arrivedAt", "departedDestAt",
        "returnedAt", "deniedAt", "overriddenAt", d."maxVisitMin",
        CASE
          WHEN "closedAutomatically"
            OR ("status" IN ('pending', 'in_transit_out', 'at_destination', 'returning', 'recalled') AND "createdAt" < ${today})
          THEN CASE WHEN "status" IN ('pending', 'denied') THEN 'not answered' ELSE 'not confirmed' END
          ELSE "status"::text
        END AS shown
      FROM "Pass" JOIN "Destination" d ON d."id" = "destinationId"
      WHERE "createdAt" >= ${utc(from)} AND "createdAt" < ${utc(to)}
    ) p`
}

export const STUDENT_TABLE = Prisma.sql`"User"`

/** More averages for lib/insights.ts: each part of the trip. */
export async function timing(from: Date, to: Date): Promise<{ label: string; minutes: number | null }[]> {
  const [row] = await prisma.$queryRaw<{ out: number | null; visit: number | null; back: number | null }[]>`
    SELECT
      AVG(${minutes(Prisma.sql`"approvedAt"`, Prisma.sql`"arrivedAt"`)})::float AS out,
      AVG(${minutes(Prisma.sql`"arrivedAt"`, Prisma.sql`"departedDestAt"`)})::float AS visit,
      AVG(${minutes(Prisma.sql`"departedDestAt"`, Prisma.sql`"returnedAt"`)})::float AS back
    FROM "Pass" WHERE "createdAt" >= ${utc(from)} AND "createdAt" < ${utc(to)}`
  return [
    { label: 'Avg Walk There', minutes: row.out },
    { label: 'Avg Visit', minutes: row.visit },
    { label: 'Avg Walk Back', minutes: row.back },
  ]
}
