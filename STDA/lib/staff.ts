import 'server-only'
import type { Prisma } from '@prisma/client'
import { lockedPeople } from './accounts'
import { STAFF_ROLES, type StaffRole } from './app-config'
import type { Refused } from './change-pass'
import { isUniqueViolation, prisma, TRANSACTION, type Db } from './db'
import { cleanRoom, cleanText } from './sanitize'
import { DEMO_LOGIN_FIXED, isDemoLogin } from './security/demo'
import { cleanEmail } from './security/input'
import { oneTimePassword, oneTimeUntil } from './security/passwords'
import { DESK_FIELDS, deskName, findDesk } from './staff-desk'

const ROLES = Object.keys(STAFF_ROLES) as StaffRole[]
const EMAIL_USED: Refused = { message: 'Someone already uses that email.', status: 409 }

const staffFields = { id: true, name: true, email: true, role: true, room: true, active: true, ...DESK_FIELDS } as const

export type StaffInput = {
  name: string
  email: string
  role: StaffRole
  room?: string | null
  destinationId?: string | null
}

export async function listStaff() {
  const staff = await prisma.user.findMany({
    where: { role: { in: ROLES } },
    orderBy: [{ active: 'desc' }, { name: 'asc' }],
    select: staffFields,
  })
  const locked = await lockedPeople(staff)
  return staff.map((person) => ({ ...person, locked: locked.has(person.id) }))
}

/** The details as they are saved, or what is wrong with them. */
async function clean(db: Db, input: StaffInput) {
  const name = cleanText(input.name, 80)
  const email = cleanEmail(input.email)
  if (!name) return { problem: 'Name is required' }
  if (!email) return { problem: 'That email is not valid.' }
  const desk = await findDesk(db, input)
  if (desk.problem !== undefined) return { problem: desk.problem }
  return {
    data: { name, email, role: input.role, room: cleanRoom(input.room, 30) || null, ...desk.data },
    desk: desk.name,
  }
}

export async function addStaff(input: StaffInput, adminId: string): Promise<Refused | { id: string; password: string }> {
  const { password, hash } = await oneTimePassword()
  try {
    return await prisma.$transaction(async (tx) => {
      const { data, problem } = await clean(tx, input)
      if (!data) return { message: problem, status: 400 as const }
      const { id } = await tx.user.create({
        data: { ...data, password: hash, passwordExpiresAt: oneTimeUntil(data.role), mustChangePassword: true },
        select: { id: true },
      })
      const details = `Added ${data.name} (${data.email}, ${STAFF_ROLES[input.role]})`
      await tx.auditLog.create({ data: { action: 'staff_added', actorId: adminId, targetId: id, details } })
      return { id, password }
    }, TRANSACTION)
  } catch (error) {
    if (!isUniqueViolation(error)) throw error
    return EMAIL_USED
  }
}

/** People are never deleted, because their name belongs to old passes. They are deactivated. */
export async function updateStaff(
  id: string,
  change: { details: StaffInput } | { active: boolean },
  adminId: string,
): Promise<Refused | null> {
  try {
    return await prisma.$transaction(async (tx) => {
      // Two admins could remove each other at the same moment. This makes the second one wait.
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "role" = 'admin' AND "active" ORDER BY "id" FOR UPDATE`
      const admin = await tx.user.findUnique({ where: { id: adminId }, select: { role: true, active: true } })
      if (admin?.role !== 'admin' || !admin.active) return { message: 'You are not allowed to do that.', status: 403 }

      const person = await tx.user.findFirst({ where: { id, role: { in: ROLES } }, select: staffFields })
      if (!person) return { message: 'That person was not found.', status: 404 }
      if (isDemoLogin(person.email)) return { message: DEMO_LOGIN_FIXED, status: 403 }

      let data: Prisma.UserUncheckedUpdateInput
      let action = 'staff_changed'
      let details: string
      if ('active' in change) {
        if (person.active === change.active) return null
        // Whoever does this stays an admin, so there is always one left.
        if (id === adminId) return { message: "You can't deactivate yourself. Ask another admin.", status: 409 }
        data = { active: change.active, tokenVersion: { increment: 1 } }
        action = change.active ? 'staff_reactivated' : 'staff_deactivated'
        details = `${change.active ? 'Reactivated' : 'Deactivated'} ${person.name}`
      } else {
        const next = await clean(tx, change.details)
        if (!next.data) return { message: next.problem, status: 400 }
        if (id === adminId && next.data.role !== 'admin') {
          return { message: "You can't change your own role. Ask another admin.", status: 409 }
        }
        data = next.data
        const words: string[] = []
        const compare = (label: string, before: string | null, after: string | null) => {
          if (before !== after) words.push(`${label} ${before ?? 'none'} → ${after ?? 'none'}`)
        }
        compare('name', person.name, next.data.name)
        compare('email', person.email, next.data.email)
        compare('role', person.role, next.data.role)
        compare('room', person.room, next.data.room)
        compare('desk', deskName(person), next.desk)
        if (words.length === 0) return null
        details = `Changed ${person.name}: ${words.join(', ')}`
      }

      await tx.user.update({ where: { id }, data })
      await tx.auditLog.create({ data: { action, actorId: adminId, targetId: id, details } })
      return null
    }, TRANSACTION)
  } catch (error) {
    if (!isUniqueViolation(error)) throw error
    return EMAIL_USED
  }
}
