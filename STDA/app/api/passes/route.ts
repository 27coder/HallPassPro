import type { Pass } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isUniqueViolation, prisma } from '@/lib/db'
import { asOfToday, closeLeftOpen, openToday } from '@/lib/passes'
import { cleanRoom, cleanText, isActiveHold } from '@/lib/sanitize'
import { startOfToday } from '@/lib/school-day'
import { id, readJson, text } from '@/lib/security/input'
import { requireUser, requireWrite } from '@/lib/session'

const Body = z.object({
  fromRoom: text('From Room'),
  destinationId: id('Please choose a destination'),
  notes: text('Notes').nullish(),
})

export async function POST(req: NextRequest) {
  const { user, error } = await requireWrite(req, 'student')
  if (error) return error

  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody

  const fromRoom = cleanRoom(body.fromRoom, 30)
  const { destinationId } = body
  const notes = body.notes ? cleanText(body.notes, 300) : null

  if (!fromRoom) {
    return NextResponse.json({ error: 'From Room is required' }, { status: 400 })
  }

  const student = await prisma.user.findUnique({ where: { id: user.id } })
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
    where: { studentId: student.id, ...openToday() },
  })
  if (existingOpen) {
    return NextResponse.json({ error: 'You already have an active pass in progress.' }, { status: 409 })
  }

  const destination = await prisma.destination.findUnique({
    where: { id: destinationId },
    include: {
      passes: {
        where: { ...openToday(), status: { in: ['in_transit_out', 'at_destination'] } },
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

  let pass
  try {
    // All or nothing: close what was left open on an earlier day, then create this one.
    const results = await prisma.$transaction([
      ...closeLeftOpen(student.id),
      prisma.pass.create({
        data: {
          studentId: student.id,
          teacherId: student.teacherId ?? undefined,
          destinationId: destination.id,
          fromRoom,
          notes,
          status: 'pending',
        },
      }),
    ])
    pass = results[results.length - 1] as Pass
  } catch (e) {
    // Two requests at once: the database lets only one through.
    if (!isUniqueViolation(e)) throw e
    return NextResponse.json({ error: 'You already have an active pass in progress.' }, { status: 409 })
  }

  return NextResponse.json({ message: 'Pass requested', id: pass.id }, { status: 201 })
}

export async function GET(req: NextRequest) {
  const { user, error } = await requireUser()
  if (error) return error

  const where: any = {}
  if (user.role === 'student') {
    where.studentId = user.id
  } else if (user.role === 'teacher') {
    const students = await prisma.user.findMany({ where: { teacherId: user.id }, select: { id: true } })
    where.OR = [{ studentId: { in: students.map((s) => s.id) } }, { teacherId: user.id }]
  } else if (user.role === 'destination') {
    if (!user.destinationId) return NextResponse.json([])
    where.destinationId = user.destinationId
    where.status = { in: ['in_transit_out', 'at_destination', 'returning', 'returned', 'recalled'] }
  } else if (user.role !== 'admin') {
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

  const today = startOfToday()
  return NextResponse.json(passes.map((p) => asOfToday(p, today)))
}
