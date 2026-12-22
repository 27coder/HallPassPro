import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/db'
import { cleanText, isActiveHold } from '@/lib/sanitize'
import { futureDate, id, readJson, text } from '@/lib/security/input'
import { requireRole, requireWrite } from '@/lib/session'

export async function GET() {
  const { user, error } = await requireRole('admin')
  if (error) return error

  const students = await prisma.user.findMany({
    where: { role: 'student' },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      email: true,
      grade: true,
      isOnHold: true,
      holdReason: true,
      holdAt: true,
      holdUntil: true,
      teacher: { select: { name: true, room: true } },
      holdBy: { select: { name: true } },
      _count: { select: { passes: true } },
    },
  })

  return NextResponse.json(
    students.map((s) => ({
      ...s,
      activeHold: isActiveHold(s),
    }))
  )
}

const Body = z.object({
  studentId: id('Please choose a student'),
  isOnHold: z.boolean({ error: 'isOnHold must be true or false' }),
  reason: text('Reason').nullish(),
  holdUntil: futureDate('The end of the hold'),
})

export async function POST(req: NextRequest) {
  const { user, error } = await requireWrite(req, 'admin')
  if (error) return error

  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody

  const { studentId, isOnHold, reason, holdUntil } = body

  const student = await prisma.user.findUnique({ where: { id: studentId } })
  if (!student || student.role !== 'student') {
    return NextResponse.json({ error: 'Student not found' }, { status: 404 })
  }

  const cleanedReason = cleanText(reason, 250) || null

  const updated = await prisma.user.update({
    where: { id: studentId },
    data: isOnHold
      ? {
          isOnHold: true,
          holdReason: cleanedReason || 'Administrative hold',
          holdAt: new Date(),
          holdUntil: holdUntil ?? null,
          holdById: user.id,
        }
      : {
          isOnHold: false,
          holdReason: null,
          holdAt: null,
          holdUntil: null,
          holdById: null,
        },
  })

  await prisma.auditLog.create({
    data: {
      action: isOnHold ? 'hold_placed' : 'hold_lifted',
      actorId: user.id,
      targetId: student.id,
      details: isOnHold
        ? `Placed ${student.name} on hold: ${cleanedReason || 'Administrative hold'}`
        : `Lifted hold on ${student.name}`,
    },
  })

  return NextResponse.json({
    id: updated.id,
    isOnHold: updated.isOnHold,
    holdReason: updated.holdReason,
    holdUntil: updated.holdUntil,
  })
}
