import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { cleanText, isActiveHold } from '@/lib/sanitize'

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
  }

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

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
  }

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

  const student = await prisma.user.findUnique({ where: { id: studentId } })
  if (!student || student.role !== 'student') {
    return NextResponse.json({ error: 'Student not found' }, { status: 404 })
  }

  const cleanedReason = cleanText(reason, 250) || null
  const parsedUntil = holdUntil ? new Date(holdUntil) : null
  const validUntil = parsedUntil && !Number.isNaN(parsedUntil.getTime()) ? parsedUntil : null

  const updated = await prisma.user.update({
    where: { id: studentId },
    data: isOnHold
      ? {
          isOnHold: true,
          holdReason: cleanedReason || 'Administrative hold',
          holdAt: new Date(),
          holdUntil: validUntil,
          holdById: session.user.id,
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
      actorId: session.user.id,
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
