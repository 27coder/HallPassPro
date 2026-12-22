import { PassStatus, type Pass } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isUniqueViolation, prisma } from '@/lib/db'
import { asOfToday, closeLeftOpen, openToday } from '@/lib/passes'
import { cleanRoom, cleanText, isActiveHold, validateText } from '@/lib/sanitize'
import { startOfToday } from '@/lib/school-day'
import { readJson, text } from '@/lib/security/input'
import { requireUser, requireWrite } from '@/lib/session'

const Body = z.object({
  fromRoom: text('From Room'),
  to: text('Destination'),
  notes: text('Notes').nullish(),
})

export async function POST(req: NextRequest) {
  const { user, error } = await requireWrite(req, 'student')
  if (error) return error

  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody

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

  const student = await prisma.user.findUnique({ where: { id: user.id } })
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
    where: { studentId: student.id, ...openToday() },
  })
  if (existingOpen) {
    return NextResponse.json(
      { error: 'You already have a pending or active hall pass.' },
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
          fromRoom: cleanRoom(body.fromRoom, 30),
          to: cleanRoom(body.to, 40),
          notes: body.notes ? cleanText(body.notes, 300) : null,
          status: 'pending',
        },
      }),
    ])
    pass = results[results.length - 1] as Pass
  } catch (e) {
    // Two requests at once: the database lets only one through.
    if (!isUniqueViolation(e)) throw e
    return NextResponse.json({ error: 'You already have a pending or active hall pass.' }, { status: 409 })
  }

  return NextResponse.json({ message: 'Pass requested', id: pass.id }, { status: 201 })
}

export async function GET(req: NextRequest) {
  const { user, error } = await requireUser()
  if (error) return error

  const { searchParams } = new URL(req.url)
  const status = searchParams.get('status')
  if (status && !Object.values<string>(PassStatus).includes(status)) {
    return NextResponse.json({ error: 'Unknown status' }, { status: 400 })
  }

  const where: any = {}
  if (user.role === 'student') {
    where.studentId = user.id
  } else if (user.role === 'teacher') {
    const students = await prisma.user.findMany({
      where: { teacherId: user.id },
      select: { id: true },
    })
    where.OR = [
      { studentId: { in: students.map((s) => s.id) } },
      { teacherId: user.id },
    ]
  } else if (user.role !== 'admin') {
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

  const today = startOfToday()
  const shown = passes.map((p) => asOfToday(p, today))
  return NextResponse.json(status ? shown.filter((p) => p.status === status) : shown)
}
