import 'server-only'
import { isUniqueViolation, prisma, TRANSACTION, type Db } from './db'
import { closeLeftOpen, openToday } from './passes'
import { cleanRoom, cleanText, isActiveHold } from './sanitize'
import type { CurrentUser } from './session'
import { lockStudents } from './students'

// The only place that gives out a pass, so every rule about who can get one is here.

/** More than a whole class in ten minutes. A stolen login can't put the whole school in the halls. */
export const MOST_PASSES = 40
const WINDOW_MINUTES = 10

export type PassInput = {
  studentId: string
  fromRoom: string
  to: string
  notes?: string | null
  maxDurationMin?: number | null
  bypassHold?: boolean | null
  overrideReason?: string | null
}

type Refused = { message: string; status: 400 | 403 | 404 | 409 | 429 }
type Issued = { id: string; message?: undefined }

/**
 * One person's passes are given out one after the other, so many requests at once can't slip past the count.
 * Call this after locking the student. Waiting for a student while holding this lock can end in a deadlock.
 */
async function hasGivenTooMany(tx: Db, userId: string): Promise<boolean> {
  // NO KEY: other changes that only point to this person don't have to wait.
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR NO KEY UPDATE`
  const since = new Date(Date.now() - WINDOW_MINUTES * 60_000)
  return (await tx.pass.count({ where: { teacherId: userId, issuedAt: { gte: since } } })) >= MOST_PASSES
}

/** Gives a student a pass, or says why not. */
export async function issuePass(input: PassInput, user: CurrentUser): Promise<Issued | Refused> {
  const fromRoom = cleanRoom(input.fromRoom, 30)
  const to = cleanRoom(input.to, 40)
  const limit = Math.min(60, Math.max(2, Math.round(input.maxDurationMin || 10)))
  if (!fromRoom) return { message: 'From Room is required', status: 400 }
  if (!to) return { message: 'Destination is required', status: 400 }

  let name = ''
  const alreadyOut = (): Refused => ({ message: `${name} already has an active pass.`, status: 409 })
  try {
    return await prisma.$transaction(async (tx): Promise<Issued | Refused> => {
      // Lock first and look after that. A hold that is being saved right now counts too.
      await lockStudents(tx, [input.studentId])
      const student = await tx.student.findUnique({ where: { id: input.studentId } })
      if (!student?.active) return { message: 'Student not found', status: 404 }
      name = student.name

      let overrideReason: string | null = null
      if (isActiveHold(student)) {
        if (user.role !== 'admin' || !input.bypassHold) {
          return { message: `${name} is on an admin hold. Only an admin can override it.`, status: 403 }
        }
        overrideReason = cleanText(input.overrideReason, 250)
        if (!overrideReason) return { message: 'Please give a reason.', status: 400 }
      }

      if (await tx.pass.findFirst({ where: { studentId: student.id, ...openToday() }, select: { id: true } })) {
        return alreadyOut()
      }
      if (await hasGivenTooMany(tx, user.id)) {
        return { message: 'You gave out very many passes in a short time. Please wait a few minutes.', status: 429 }
      }

      await closeLeftOpen(tx, student.id)
      const created = await tx.pass.create({
        data: {
          studentId: student.id,
          teacherId: user.id,
          fromRoom,
          to,
          notes: cleanText(input.notes, 300) || null,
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
            ? `Issued a pass for ${name} despite a hold: ${overrideReason}`
            : `Issued pass for ${name} (Rm ${fromRoom} → ${to}, ${limit}m limit)`,
        },
      })
      return created
    }, TRANSACTION)
  } catch (error) {
    // The lock already prevents this. If it ever fails, the database still lets only one through.
    if (!isUniqueViolation(error)) throw error
    return alreadyOut()
  }
}
