import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { cleanRoom, cleanText, isActiveHold, validateText } from '@/lib/sanitize'

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'student') {
    return NextResponse.json({ error: 'Only students can request passes' }, { status: 401 })
  }

  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const fromRoomCheck = validateText(cleanRoom(body.fromRoom, 1000), 'From Room', 1, 30)
  if (!fromRoomCheck.valid) {
    return NextResponse.json({ error: fromRoomCheck.error }, { status: 400 })
  }

  const toCheck = validateText(cleanRoom(body.to, 1000), 'Destination', 1, 40)
  if (!toCheck.valid) {
    return NextResponse.json({ error: toCheck.error }, { status: 400 })
  }

  if (body.notes) {
    const notesCheck = validateText(body.notes, 'Notes', 0, 300)
    if (!notesCheck.valid) {
      return NextResponse.json({ error: notesCheck.error }, { status: 400 })
    }
  }

  const student = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (!student || student.role !== 'student') {
    return NextResponse.json({ error: 'Invalid user' }, { status: 400 })
  }

  // Enforce active admin hold
  if (isActiveHold(student)) {
    return NextResponse.json(
      {
        error: `Hall pass privileges are currently on hold${student.holdReason ? `: ${student.holdReason}` : '.'}`,
        onHold: true,
      },
      { status: 403 }
    )
  }

  // Prevent stacking multiple pending/active passes for the same student
  const existingOpen = await prisma.pass.findFirst({
    where: {
      studentId: student.id,
      status: { in: ['pending', 'approved', 'recalled'] },
    },
  })
  if (existingOpen) {
    return NextResponse.json(
      { error: 'You already have a pending or active hall pass.' },
      { status: 409 }
    )
  }

  const pass = await prisma.pass.create({
    data: {
      studentId: student.id,
      teacherId: student.teacherId ?? undefined,
      fromRoom: cleanRoom(body.fromRoom, 30),
      to: cleanRoom(body.to, 40),
      notes: body.notes ? cleanText(body.notes, 300) : null,
      status: 'pending',
    },
  })

  return NextResponse.json({ message: 'Pass requested', id: pass.id }, { status: 201 })
}

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const status = searchParams.get('status')

  const where: any = {}
  if (session.user.role === 'student') {
    where.studentId = session.user.id
  } else if (session.user.role === 'teacher') {
    const students = await prisma.user.findMany({
      where: { teacherId: session.user.id },
      select: { id: true },
    })
    where.OR = [
      { studentId: { in: students.map((s) => s.id) } },
      { teacherId: session.user.id },
    ]
  } else if (session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (status) {
    where.status = status
  }

  const passes = await prisma.pass.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      student: {
        select: {
          id: true,
          name: true,
          grade: true,
          isOnHold: true,
          holdReason: true,
          holdUntil: true,
        },
      },
      teacher: { select: { id: true, name: true, room: true } },
      overriddenBy: { select: { id: true, name: true } },
    },
  })

  return NextResponse.json(passes)
}
