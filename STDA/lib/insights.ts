import 'server-only'
import { Prisma } from '@prisma/client'
import { prisma } from './db'
import { REFUSED_STATUS } from './pass-rules'
import { passRows, STUDENT_TABLE, timing } from './passes'
import { addDays, SCHOOL_TIME_ZONE, startOfDate } from './school-day'
import { countOnHold } from './students'

// The numbers for the admin screen, all counted by the database.

const FIRST_HOUR = 7
const LAST_HOUR = 16
const LONGEST_LIST = 6

type Count = { name: string; count: number }
type PersonCount = { name: string; total: number; refused: number; late: number }

const one = (value: number | null) => Math.round((value ?? 0) * 10) / 10

/** `from` and `to` are dates at the school, and both are included. */
export async function insights(from: string, to: string) {
  const start = startOfDate(from)
  const end = startOfDate(addDays(to, 1))
  const rows = passRows(start, end)
  // The time is stored as UTC. Turn it into the time on the school's clock.
  const hour = Prisma.sql`EXTRACT(HOUR FROM r.at AT TIME ZONE 'UTC' AT TIME ZONE ${SCHOOL_TIME_ZONE})::int`

  const [totals, places, students, teachers, hours, times, onHold, auditLog] = await Promise.all([
    prisma.$queryRaw<{ total: number; overrides: number; refused: number; unconfirmed: number; minutes: number | null }[]>`
      SELECT COUNT(*)::int AS total,
        COUNT(r."overriddenAt")::int AS overrides,
        COUNT(*) FILTER (WHERE r.shown = ${REFUSED_STATUS})::int AS refused,
        COUNT(*) FILTER (WHERE r.shown = 'not confirmed')::int AS unconfirmed,
        AVG(r.minutes)::float AS minutes
      FROM (${rows}) r`,
    prisma.$queryRaw<Count[]>`
      SELECT r.place AS name, COUNT(*)::int AS count
      FROM (${rows}) r GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT ${LONGEST_LIST}`,
    prisma.$queryRaw<PersonCount[]>`
      SELECT s."name", COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE r.shown = ${REFUSED_STATUS})::int AS refused,
        COUNT(*) FILTER (WHERE r.late)::int AS late
      FROM (${rows}) r JOIN ${STUDENT_TABLE} s ON s."id" = r."studentId"
      GROUP BY s."id", s."name" ORDER BY 2 DESC, 1 LIMIT ${LONGEST_LIST}`,
    prisma.$queryRaw<PersonCount[]>`
      SELECT t."name", COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE r.shown = ${REFUSED_STATUS})::int AS refused,
        COUNT(*) FILTER (WHERE r.late)::int AS late
      FROM (${rows}) r JOIN "User" t ON t."id" = r."teacherId"
      GROUP BY t."id", t."name" ORDER BY 2 DESC, 1 LIMIT 100`,
    prisma.$queryRaw<{ hour: number; count: number }[]>`
      SELECT ${hour} AS hour, COUNT(*)::int AS count FROM (${rows}) r GROUP BY 1`,
    timing(start, end),
    countOnHold(prisma),
    prisma.auditLog.findMany({
      take: 25,
      orderBy: { createdAt: 'desc' },
      select: { id: true, action: true, details: true, createdAt: true, actor: { select: { name: true } } },
    }),
  ])

  // Always show the school day, and any other hour that has passes.
  const counts = new Map(hours.map((row) => [row.hour, row.count]))
  const first = Math.min(FIRST_HOUR, ...counts.keys())
  const last = Math.max(LAST_HOUR, ...counts.keys())

  return {
    from,
    to,
    onHold,
    total: totals[0].total,
    overrides: totals[0].overrides,
    refused: totals[0].refused,
    unconfirmed: totals[0].unconfirmed,
    averages: [...times, { label: 'Avg Time Out', minutes: totals[0].minutes }].map((row) => ({
      ...row,
      minutes: one(row.minutes),
    })),
    places,
    students,
    teachers,
    hours: Array.from({ length: last - first + 1 }, (_, i) => ({ hour: first + i, count: counts.get(first + i) ?? 0 })),
    auditLog,
  }
}
