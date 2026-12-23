import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isUniqueViolation, prisma, TRANSACTION } from '@/lib/db'
import { todaysPasses } from '@/lib/pass-list'
import { closeLeftOpen, openToday } from '@/lib/passes'
import { refuse } from '@/lib/respond'
import { cleanRoom, cleanText } from '@/lib/sanitize'
import { id, readJson, text } from '@/lib/security/input'
import { requireUser, requireWrite } from '@/lib/session'
import { getStudent } from '@/lib/students'

const Body = z.object({
  teacherId: id('Please choose the teacher you are with').nullish(),
  fromRoom: text('From Room'),
  to: text('Destination'),
  notes: text('Notes').nullish(),
})

const ALREADY_OPEN = 'You already have a pending or active hall pass.'

/** A student asks the teacher they are with. Without a choice, that is their own teacher. */
export async function POST(req: NextRequest) {
  const { user, error } = await requireWrite(req, 'student')
  if (error) return error
  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody

  const fromRoom = cleanRoom(body.fromRoom, 30)
  const to = cleanRoom(body.to, 40)
  if (!fromRoom) return refuse('From Room is required')
  if (!to) return refuse('Destination is required')

  const student = await getStudent(prisma, user.id)
  if (!student) return refuse('Please log in again.', 401)
  if (student.onHold) {
    return refuse(`Hall pass privileges are currently on hold${student.holdReason ? `: ${student.holdReason}` : '.'}`, 403)
  }

  const teacherId = body.teacherId || student.teacherId
  const teacher =
    teacherId && (await prisma.user.findFirst({ where: { id: teacherId, role: 'teacher', active: true }, select: { id: true } }))
  if (!teacher) return refuse('Please choose the teacher you are with.')

  if (await prisma.pass.findFirst({ where: { studentId: student.id, ...openToday() }, select: { id: true } })) {
    return refuse(ALREADY_OPEN, 409)
  }

  try {
    const pass = await prisma.$transaction(async (tx) => {
      await closeLeftOpen(tx, student.id)
      return tx.pass.create({
        data: {
          studentId: student.id,
          teacherId: teacher.id,
          fromRoom,
          to,
          notes: cleanText(body.notes, 300) || null,
          status: 'pending',
        },
        select: { id: true },
      })
    }, TRANSACTION)
    return NextResponse.json({ id: pass.id }, { status: 201 })
  } catch (e) {
    // Two requests at once: the database lets only one through.
    if (!isUniqueViolation(e)) throw e
    return refuse(ALREADY_OPEN, 409)
  }
}

export async function GET() {
  const { user, error } = await requireUser()
  if (error) return error
  return NextResponse.json(await todaysPasses(user))
}
