import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { cleanRoom, cleanText, isActiveHold } from '@/lib/sanitize'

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

  const fromRoom = cleanRoom(body.fromRoom, 30)
  const destinationId = typeof body.destinationId === 'string' ? body.destinationId : ''
  const notes = body.notes ? cleanText(body.notes, 300) : null

  if (!fromRoom || !destinationId) {
    return NextResponse.json({ error: 'From Room and Destination are required' }, { status: 400 })
  }

  const student = await prisma.user.findUnique({ where: { id: session.user.id } })
  if (!student || student.role !== 'student') {
    return NextResponse.json({ error: 'Invalid student' }, { status: 400 })
  }

  if (isActiveHold(student)) {
    return NextResponse.json(
      { error: `Hall pass hold active${student.holdReason ? `: ${student.holdReason}` : '.'}` },
      { status: 403 }
    )
  }

  const existingOpen = await prisma.pass.findFirst({
    where: {
      studentId: student.id,
      status: { in: ['pending', 'in_transit_out', 'at_destination', 'returning', 'recalled'] },
    },
  })
  if (existingOpen) {
    return NextResponse.json({ error: 'You already have an active pass in progress.' }, { status: 409 })
  }

  const destination = await prisma.destination.findUnique({
    where: { id: destinationId },
    include: {
      passes: {
        where: { status: { in: ['in_transit_out', 'at_destination'] } },
        select: { id: true },
      },
    },
  })
  if (!destination) return NextResponse.json({ error: 'Destination not found' }, { status: 404 })
  if (!destination.isOpen) {
    return NextResponse.json({ error: `${destination.name} is currently closed.` }, { status: 409 })
  }
  if (destination.passes.length >= destination.capacity) {
    return NextResponse.json(
      { error: `${destination.name} is at full capacity (${destination.passes.length}/${destination.capacity}).` },
      { status: 409 }
    )
  }

  const pass = await prisma.pass.create({
    data: {
      studentId: student.id,
      teacherId: student.teacherId ?? undefined,
      destinationId: destination.id,
      fromRoom,
      notes,
      status: 'pending',
    },
  })

  return NextResponse.json({ message: 'Pass requested', id: pass.id }, { status: 201 })
}

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const where: any = {}
  if (session.user.role === 'student') {
    where.studentId = session.user.id
  } else if (session.user.role === 'teacher') {
    const students = await prisma.user.findMany({ where: { teacherId: session.user.id }, select: { id: true } })
    where.OR = [{ studentId: { in: students.map((s) => s.id) } }, { teacherId: session.user.id }]
  } else if (session.user.role === 'destination') {
    if (!session.user.destinationId) return NextResponse.json([])
    where.destinationId = session.user.destinationId
    where.status = { in: ['in_transit_out', 'at_destination', 'returning', 'returned', 'recalled'] }
  } else if (session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const passes = await prisma.pass.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      student: { select: { id: true, name: true, grade: true, isOnHold: true, holdReason: true, holdUntil: true } },
      teacher: { select: { id: true, name: true, room: true } },
      destination: { select: { id: true, name: true, room: true, capacity: true, maxVisitMin: true, isOpen: true } },
      overriddenBy: { select: { name: true } },
    },
  })

  return NextResponse.json(passes)
}
