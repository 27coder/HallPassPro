import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isUniqueViolation, prisma, TRANSACTION } from '@/lib/db'
import { todaysPasses } from '@/lib/pass-list'
import { closeLeftOpen, openToday } from '@/lib/passes'
import { refuse } from '@/lib/respond'
import { cleanRoom, cleanText, isActiveHold } from '@/lib/sanitize'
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

/** Any teacher can give any active student a pass. The audit log keeps who did. */
export async function POST(req: NextRequest) {
  const { user, error } = await requireWrite(req, 'teacher', 'admin')
  if (error) return error
  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody

  const fromRoom = cleanRoom(body.fromRoom, 30)
  const to = cleanRoom(body.to, 40)
  const limit = Math.min(60, Math.max(2, Math.round(body.maxDurationMin || 10)))
  if (!fromRoom) return refuse('From Room is required')
  if (!to) return refuse('Destination is required')

  const student = await prisma.student.findUnique({ where: { id: body.studentId } })
  if (!student?.active) return refuse('Student not found', 404)

  let overrideReason: string | null = null
  if (isActiveHold(student)) {
    if (user.role !== 'admin' || !body.bypassHold) {
      return refuse(`${student.name} is on an admin hold. Only an admin can override it.`, 403)
    }
    overrideReason = cleanText(body.overrideReason, 250)
    if (!overrideReason) return refuse('Please give a reason.')
  }

  const alreadyOut = `${student.name} already has an active pass.`
  if (await prisma.pass.findFirst({ where: { studentId: student.id, ...openToday() }, select: { id: true } })) {
    return refuse(alreadyOut, 409)
  }

  try {
    const pass = await prisma.$transaction(async (tx) => {
      await closeLeftOpen(tx, student.id)
      const created = await tx.pass.create({
        data: {
          studentId: student.id,
          teacherId: user.id,
          fromRoom,
          to,
          notes: cleanText(body.notes, 300) || null,
          maxDurationMin: limit,
          status: 'active',
          ...(overrideReason && { overriddenById: user.id, overrideReason, overriddenAt: new Date() }),
        },
        select: { id: true },
      })
      await tx.auditLog.create({
        data: {
          action: overrideReason ? 'pass_override' : 'pass_issued',
          actorId: user.id,
          targetId: created.id,
          details: overrideReason
            ? `Issued a pass for ${student.name} despite a hold: ${overrideReason}`
            : `Issued pass for ${student.name} (Rm ${fromRoom} → ${to}, ${limit}m limit)`,
        },
      })
      return created
    }, TRANSACTION)
    return NextResponse.json({ id: pass.id }, { status: 201 })
  } catch (e) {
    // Two requests at once: the database lets only one through.
    if (!isUniqueViolation(e)) throw e
    return refuse(alreadyOut, 409)
  }
}

export async function GET() {
  const { user, error } = await requireUser()
  if (error) return error
  return NextResponse.json(await todaysPasses(user))
}
