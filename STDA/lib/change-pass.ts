import 'server-only'
import type { PassStatus, Prisma } from '@prisma/client'
import { isUniqueViolation, prisma, TRANSACTION, type Db } from './db'
import { ACTIONS, OPEN_STATUSES, OVERRIDES, refusal, type Action } from './pass-rules'
import { actionChange, checkFirst, isFromEarlierDay, overrideChange, PASS_FIELDS, ruleSubject, shownStatus } from './passes'
import { cleanText } from './sanitize'
import type { CurrentUser } from './session'
import { lockStudents } from './students'

export type Refused = { message: string; status: 400 | 403 | 404 | 409 }

const NOT_FOUND: Refused = { message: 'Pass not found', status: 404 }
const CHANGED: Refused = { message: 'Someone else just changed this pass. Please look again.', status: 409 }

/**
 * Reads the pass. If it is about to be open, nobody can change its student until we are done:
 * a hold that is being saved right now counts too.
 */
async function loadPass(db: Db, id: string, to: PassStatus) {
  if (OPEN_STATUSES.includes(to)) {
    const pass = await db.pass.findUnique({ where: { id }, select: { studentId: true } })
    if (pass) await lockStudents(db, [pass.studentId])
  }
  return db.pass.findUnique({ where: { id }, select: PASS_FIELDS })
}

/** Saves the change and its audit entry together, and only if the pass still has the status we saw. */
async function save(
  db: Db,
  pass: { id: string; status: PassStatus },
  data: Prisma.PassUncheckedUpdateManyInput,
  entry: { action: string; actorId: string; details: string },
): Promise<Refused | null> {
  const { count } = await db.pass.updateMany({ where: { id: pass.id, status: pass.status }, data })
  if (count === 0) return CHANGED
  await db.auditLog.create({ data: { ...entry, targetId: pass.id } })
  return null
}

/** Does one of the everyday actions. Returns why not, or null when it is done. */
export async function changePass(
  id: string,
  action: Action,
  user: CurrentUser,
  note?: string | null,
): Promise<Refused | null> {
  return prisma.$transaction(async (tx) => {
    const pass = await loadPass(tx, id, ACTIONS[action].to)
    if (!pass) return NOT_FOUND
    const refused = refusal(action, user, ruleSubject(pass))
    if (refused) return refused
    const problem = await checkFirst(tx, action, pass)
    if (problem) return { message: problem, status: 409 }

    const { data, log, details } = actionChange(action, pass, user, cleanText(note, 250))
    return save(tx, pass, data, { action: log, actorId: user.id, details })
  }, TRANSACTION)
}

export async function overridePass(id: string, to: PassStatus, reason: string, user: CurrentUser): Promise<Refused | null> {
  let name = ''
  try {
    return await prisma.$transaction(async (tx) => {
      const pass = await loadPass(tx, id, to)
      if (!pass) return NOT_FOUND
      name = pass.student.name

      if (isFromEarlierDay(pass) && OPEN_STATUSES.includes(to)) {
        return { message: 'This pass is from an earlier day. A new pass is needed.', status: 409 }
      }
      if (!pass.student.active && OPEN_STATUSES.includes(to)) return { message: 'This student is deactivated.', status: 409 }
      const shown = shownStatus(pass)
      if (!OVERRIDES[shown].includes(to)) {
        const words = (status: string) => status.replace(/_/g, ' ')
        return { message: `A pass that is "${words(shown)}" can't be changed to "${words(to)}".`, status: 409 }
      }

      const data = {
        status: to,
        closedAutomatically: false,
        overriddenById: user.id,
        overriddenAt: new Date(),
        overrideReason: reason,
        ...overrideChange(pass, to, user),
      }
      const details = `Overrode ${name}'s pass (${shown} → ${to}): ${reason}`
      return save(tx, pass, data, { action: 'pass_override', actorId: user.id, details })
    }, TRANSACTION)
  } catch (error) {
    // The database allows only one open pass per student.
    if (!isUniqueViolation(error)) throw error
    return { message: `${name} already has another open pass. Close that one first.`, status: 409 }
  }
}
