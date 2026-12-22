import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { asOfToday } from '@/lib/passes'
import { isActiveHold } from '@/lib/sanitize'
import { startOfToday } from '@/lib/school-day'
import { requireRole } from '@/lib/session'

export async function GET() {
  const { user, error } = await requireRole('admin')
  if (error) return error

  const [storedPasses, students, auditLogs] = await Promise.all([
    prisma.pass.findMany({
      include: {
        student: { select: { id: true, name: true, grade: true, isOnHold: true, holdUntil: true } },
        teacher: { select: { id: true, name: true, room: true } },
      },
      orderBy: { issuedAt: 'desc' },
    }),
    prisma.student.findMany({
      select: { id: true, name: true, isOnHold: true, holdUntil: true },
    }),
    prisma.auditLog.findMany({
      take: 25,
      orderBy: { createdAt: 'desc' },
      include: { actor: { select: { name: true, role: true } } },
    }),
  ])

  const today = startOfToday()
  const passes = storedPasses.map((p) => asOfToday(p, today))

  const now = Date.now()
  const durations = passes
    .filter((p) => p.returnedAt)
    .map((p) => (p.returnedAt!.getTime() - p.issuedAt.getTime()) / 60000)
  const avgDurationMin =
    durations.length > 0
      ? Math.round((durations.reduce((a, b) => a + b, 0) / durations.length) * 10) / 10
      : 0

  const overduePasses = passes
    .filter((p) => p.status === 'active' && (now - p.issuedAt.getTime()) / 60000 >= p.maxDurationMin)
    .map((p) => ({
      id: p.id,
      studentName: p.student.name,
      fromRoom: p.fromRoom,
      to: p.to,
      minutesOut: Math.floor((now - p.issuedAt.getTime()) / 60000),
      limit: p.maxDurationMin,
    }))

  const destMap = new Map<string, number>()
  const studentMap = new Map<string, { name: string; total: number; overdue: number; revoked: number; onHold: boolean }>()
  const teacherMap = new Map<string, { name: string; issued: number; active: number }>()
  const hourCounts = new Array<number>(24).fill(0)

  for (const p of passes) {
    destMap.set(p.to, (destMap.get(p.to) || 0) + 1)

    const sEntry = studentMap.get(p.studentId) || {
      name: p.student.name,
      total: 0,
      overdue: 0,
      revoked: 0,
      onHold: isActiveHold(p.student),
    }
    sEntry.total += 1
    if (p.status === 'revoked') sEntry.revoked += 1
    const endedAt = p.returnedAt ?? (p.status === 'revoked' ? p.overriddenAt : null)
    const stillOut = p.status === 'active' || p.status === 'recalled'
    // Not known for a pass left open on an earlier day.
    const outUntil = endedAt?.getTime() ?? (stillOut ? now : null)
    if (outUntil !== null && (outUntil - p.issuedAt.getTime()) / 60000 >= p.maxDurationMin) {
      sEntry.overdue += 1
    }
    studentMap.set(p.studentId, sEntry)

    const tEntry = teacherMap.get(p.teacherId) || { name: p.teacher.name, issued: 0, active: 0 }
    tEntry.issued += 1
    if (p.status === 'active' || p.status === 'recalled') tEntry.active += 1
    teacherMap.set(p.teacherId, tEntry)

    hourCounts[new Date(p.issuedAt).getHours()] += 1
  }

  return NextResponse.json({
    kpis: {
      total: passes.length,
      active: passes.filter((p) => p.status === 'active').length,
      returned: passes.filter((p) => p.status === 'returned').length,
      revoked: passes.filter((p) => p.status === 'revoked').length,
      recalled: passes.filter((p) => p.status === 'recalled').length,
      overrides: passes.filter((p) => p.overriddenAt !== null).length,
      onHold: students.filter((s) => isActiveHold(s)).length,
      avgDurationMin,
    },
    overduePasses,
    topDestinations: Array.from(destMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
    topStudents: Array.from(studentMap.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 6),
    teacherBreakdown: Array.from(teacherMap.values()).sort((a, b) => b.issued - a.issued),
    peakHours: hourCounts
      .map((count, hour) => ({ hour, label: `${hour % 12 || 12}${hour < 12 ? 'a' : 'p'}`, count }))
      .filter((h) => h.hour >= 7 && h.hour <= 16),
    auditLogs,
  })
}
