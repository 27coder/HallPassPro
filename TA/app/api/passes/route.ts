import { PassStatus, type Pass } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isUniqueViolation, prisma } from '@/lib/db'
import { asOfToday, closeLeftOpen, openToday } from '@/lib/passes'
import { cleanRoom, cleanText, isActiveHold, validateText } from '@/lib/sanitize'
import { startOfToday } from '@/lib/school-day'
import { id, readJson, text } from '@/lib/security/input'
import { requireUser, requireWrite } from '@/lib/session'

const Body = z.object({
  studentId: id('Please select a student'),
  fromRoom: text('From Room'),
  to: text('Destination'),
  notes: text('Notes').nullish(),
  maxDurationMin: z.number({ error: 'Time Limit must be a number' }).nullish(),
  bypassHold: z.boolean({ error: 'bypassHold must be true or false' }).nullish(),
  overrideReason: text('Reason').nullish(),
})

export async function POST(req: NextRequest) {
  const { user, error } = await requireWrite(req, 'teacher', 'admin')
  if (error) return error

  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody

  const { studentId, fromRoom, to, notes, maxDurationMin, bypassHold, overrideReason } = body

  const fromCheck = validateText(cleanRoom(fromRoom, 1000), 'From Room', 1, 30)
  if (!fromCheck.valid) return NextResponse.json({ error: fromCheck.error }, { status: 400 })

  const toCheck = validateText(cleanRoom(to, 1000), 'Destination', 1, 40)
  if (!toCheck.valid) return NextResponse.json({ error: toCheck.error }, { status: 400 })

  const student = await prisma.student.findUnique({ where: { id: studentId } })
  if (!student) {
    return NextResponse.json({ error: 'Student not found' }, { status: 404 })
  }

  if (user.role === 'teacher' && student.teacherId !== user.id) {
    return NextResponse.json({ error: 'You can only issue passes for students on your roster' }, { status: 403 })
  }

  const holdActive = isActiveHold(student)
  if (holdActive) {
    if (user.role !== 'admin' || !bypassHold) {
      return NextResponse.json(
        {
          error: `${student.name} is on an admin hold${student.holdReason ? `: ${student.holdReason}` : ''}.`,
          onHold: true,
        },
        { status: 403 }
      )
    }
  }

  const existingActive = await prisma.pass.findFirst({
    where: { studentId: student.id, ...openToday() },
  })
  if (existingActive) {
    return NextResponse.json(
      { error: `${student.name} already has an active pass to ${existingActive.to}.` },
      { status: 409 }
    )
  }

  const duration = Math.min(60, Math.max(2, Number(maxDurationMin) || 10))
  const isOverride = holdActive && user.role === 'admin' && Boolean(bypassHold)
  const cleanedOverrideReason = isOverride ? cleanText(overrideReason, 250) || 'Admin hold override' : null

  let pass
  try {
    // All or nothing: close what was left open on an earlier day, then create this one.
    const results = await prisma.$transaction([
      closeLeftOpen(student.id),
      prisma.pass.create({
        data: {
          studentId: student.id,
          teacherId: user.id,
          fromRoom: cleanRoom(fromRoom, 30),
          to: cleanRoom(to, 40),
          notes: notes ? cleanText(notes, 300) : null,
          maxDurationMin: duration,
          status: 'active',
          overriddenById: isOverride ? user.id : null,
          overrideReason: cleanedOverrideReason,
          overriddenAt: isOverride ? new Date() : null,
        },
      }),
    ])
    pass = results[results.length - 1] as Pass
  } catch (e) {
    // Two requests at once: the database lets only one through.
    if (!isUniqueViolation(e)) throw e
    return NextResponse.json({ error: `${student.name} already has an active pass.` }, { status: 409 })
  }

  await prisma.auditLog.create({
    data: {
      action: isOverride ? 'pass_override' : 'pass_issued',
      actorId: user.id,
      targetId: pass.id,
      details: isOverride
        ? `Issued override pass for ${student.name} (bypassed hold): ${cleanedOverrideReason}`
        : `Issued pass for ${student.name} (Rm ${pass.fromRoom} → ${pass.to}, ${duration}m limit)`,
    },
  })

  return NextResponse.json({ message: 'Pass issued', id: pass.id }, { status: 201 })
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
  if (user.role === 'teacher') {
    where.OR = [
      { teacherId: user.id },
      { student: { teacherId: user.id } },
    ]
  } else if (user.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (status) where.status = status

  const passes = await prisma.pass.findMany({
    where,
    orderBy: { issuedAt: 'desc' },
    include: {
      student: { select: { id: true, name: true, studentNumber: true, grade: true, isOnHold: true, holdUntil: true } },
      teacher: { select: { id: true, name: true, room: true } },
      overriddenBy: { select: { name: true } },
    },
  })

  const today = startOfToday()
  const shown = passes.map((p) => asOfToday(p, today))
  return NextResponse.json(status ? shown.filter((p) => p.status === status) : shown)
}
