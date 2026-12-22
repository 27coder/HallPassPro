import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { cleanText } from '@/lib/sanitize'
import { requireRole } from '@/lib/session'

export async function POST(req: NextRequest) {
  const { user, error } = await requireRole('admin')
  if (error) return error

  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const { studentId, isOnHold, reason, holdUntil } = body
  if (!studentId || typeof isOnHold !== 'boolean') {
    return NextResponse.json({ error: 'studentId and isOnHold are required' }, { status: 400 })
  }

  const student = await prisma.student.findUnique({ where: { id: studentId } })
  if (!student) {
    return NextResponse.json({ error: 'Student not found' }, { status: 404 })
  }

  const cleanedReason = cleanText(reason, 250) || null
  const parsedUntil = holdUntil ? new Date(holdUntil) : null
  const validUntil = parsedUntil && !Number.isNaN(parsedUntil.getTime()) ? parsedUntil : null

  const updated = await prisma.student.update({
    where: { id: studentId },
    data: isOnHold
      ? {
          isOnHold: true,
          holdReason: cleanedReason || 'Administrative hold',
          holdAt: new Date(),
          holdUntil: validUntil,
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

  return NextResponse.json(updated)
}
