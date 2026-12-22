import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { asOfToday, openToday } from '@/lib/passes'
import { isActiveHold } from '@/lib/sanitize'
import { startOfToday } from '@/lib/school-day'
import { requireRole } from '@/lib/session'

export async function GET() {
  const { user, error } = await requireRole('admin')
  if (error) return error

  const [storedPasses, students, destinations, auditLogs] = await Promise.all([
    prisma.pass.findMany({
      include: {
        student: { select: { name: true, isOnHold: true, holdUntil: true } },
        destination: { select: { name: true, maxVisitMin: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.user.findMany({ where: { role: 'student' }, select: { isOnHold: true, holdUntil: true } }),
    prisma.destination.findMany({
      include: {
        passes: { where: { ...openToday(), status: { in: ['in_transit_out', 'at_destination'] } }, select: { id: true } },
      },
    }),
    prisma.auditLog.findMany({
      take: 25,
      orderBy: { createdAt: 'desc' },
      include: { actor: { select: { name: true } } },
    }),
  ])

  const today = startOfToday()
  const passes = storedPasses.map((p) => asOfToday(p, today))

  const now = Date.now()
  const transitOutMins = passes
    .filter((p) => p.approvedAt && p.arrivedAt)
    .map((p) => (p.arrivedAt!.getTime() - p.approvedAt!.getTime()) / 60000)
  const visitMins = passes
    .filter((p) => p.arrivedAt && p.departedDestAt)
    .map((p) => (p.departedDestAt!.getTime() - p.arrivedAt!.getTime()) / 60000)
  const transitBackMins = passes
    .filter((p) => p.departedDestAt && p.returnedAt)
    .map((p) => (p.returnedAt!.getTime() - p.departedDestAt!.getTime()) / 60000)

  const avg = (arr: number[]) =>
    arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : 0

  const transitAlerts = passes
    .filter(
      (p) =>
        (p.status === 'in_transit_out' && p.approvedAt && (now - p.approvedAt.getTime()) / 60000 >= 3) ||
        (p.status === 'returning' && p.departedDestAt && (now - p.departedDestAt.getTime()) / 60000 >= 3)
    )
    .map((p) => ({
      id: p.id,
      studentName: p.student.name,
      destinationName: p.destination.name,
      leg: p.status === 'in_transit_out' ? 'Heading to destination' : 'Returning to class',
      minutes: Math.floor(
        (now - (p.status === 'in_transit_out' ? p.approvedAt! : p.departedDestAt!).getTime()) / 60000
      ),
    }))

  return NextResponse.json({
    kpis: {
      total: passes.length,
      pending: passes.filter((p) => p.status === 'pending').length,
      inTransitOut: passes.filter((p) => p.status === 'in_transit_out').length,
      atDestination: passes.filter((p) => p.status === 'at_destination').length,
      returning: passes.filter((p) => p.status === 'returning').length,
      returned: passes.filter((p) => p.status === 'returned').length,
      onHold: students.filter((s) => isActiveHold(s)).length,
      overrides: passes.filter((p) => p.overriddenAt !== null).length,
      avgTransitOutMin: avg(transitOutMins),
      avgVisitMin: avg(visitMins),
      avgTransitBackMin: avg(transitBackMins),
    },
    transitAlerts,
    destinations: destinations.map((d) => ({
      id: d.id,
      name: d.name,
      room: d.room,
      capacity: d.capacity,
      occupancy: d.passes.length,
      isOpen: d.isOpen,
    })),
    auditLogs,
  })
}
