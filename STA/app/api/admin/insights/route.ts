import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { asOfToday, NOT_CONFIRMED } from '@/lib/passes'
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
      orderBy: { createdAt: 'desc' },
    }),
    prisma.user.findMany({
      where: { role: 'student' },
      select: { id: true, name: true, grade: true, isOnHold: true, holdUntil: true },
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
    .filter((p) => p.approvedAt && p.returnedAt)
    .map((p) => (p.returnedAt!.getTime() - p.approvedAt!.getTime()) / 60000)
  const avgDurationMin =
    durations.length > 0
      ? Math.round((durations.reduce((a, b) => a + b, 0) / durations.length) * 10) / 10
      : 0

  const overduePasses = passes
    .filter((p) => p.status === 'approved' && p.approvedAt && (now - p.approvedAt.getTime()) / 60000 >= 10)
    .map((p) => ({
      id: p.id,
      studentName: p.student.name,
      fromRoom: p.fromRoom,
      to: p.to,
      minutesOut: Math.floor((now - p.approvedAt!.getTime()) / 60000),
    }))

  const destMap = new Map<string, number>()
  const studentMap = new Map<string, { name: string; total: number; denied: number; overdue: number; onHold: boolean }>()
  const teacherMap = new Map<string, { name: string; approved: number; denied: number; total: number }>()
  const hourCounts = new Array<number>(24).fill(0)

  for (const p of passes) {
    destMap.set(p.to, (destMap.get(p.to) || 0) + 1)

    const sEntry = studentMap.get(p.studentId) || {
      name: p.student.name,
      total: 0,
      denied: 0,
      overdue: 0,
      onHold: isActiveHold(p.student),
    }
    sEntry.total += 1
    if (p.status === 'denied') sEntry.denied += 1
    const endedAt = p.returnedAt ?? (p.status === 'denied' ? p.deniedAt ?? p.overriddenAt : null)
    const stillOut = p.status === 'approved' || p.status === 'recalled'
    // Not known for a pass left open on an earlier day.
    const outUntil = endedAt?.getTime() ?? (stillOut ? now : null)
    if (p.approvedAt && outUntil !== null && (outUntil - p.approvedAt.getTime()) / 60000 >= 10) {
      sEntry.overdue += 1
    }
    studentMap.set(p.studentId, sEntry)

    if (p.teacher) {
      const tEntry = teacherMap.get(p.teacher.id) || {
        name: p.teacher.name,
        approved: 0,
        denied: 0,
        total: 0,
      }
      tEntry.total += 1
      if (p.status === 'approved' || p.status === 'returned' || p.status === NOT_CONFIRMED) tEntry.approved += 1
      if (p.status === 'denied') tEntry.denied += 1
      teacherMap.set(p.teacher.id, tEntry)
    }

    const hour = new Date(p.createdAt).getHours()
    hourCounts[hour] += 1
  }

  return NextResponse.json({
    kpis: {
      total: passes.length,
      pending: passes.filter((p) => p.status === 'pending').length,
      active: passes.filter((p) => p.status === 'approved').length,
      denied: passes.filter((p) => p.status === 'denied').length,
      returned: passes.filter((p) => p.status === 'returned').length,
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
    teacherBreakdown: Array.from(teacherMap.values()).sort((a, b) => b.total - a.total),
    peakHours: hourCounts
      .map((count, hour) => ({ hour, label: `${hour % 12 || 12}${hour < 12 ? 'a' : 'p'}`, count }))
      .filter((h) => h.hour >= 7 && h.hour <= 16),
    auditLogs,
  })
}
