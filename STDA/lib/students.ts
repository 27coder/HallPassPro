import 'server-only'
import type { Prisma, Role } from '@prisma/client'
import { containing, type Db } from './db'
import { FOUND_PASS_FIELDS, foundPass, openToday } from './passes'
import { isActiveHold } from './sanitize'
import { cleanEmail } from './security/input'
import { oneTimePassword, oneTimeUntil } from './security/passwords'

// How this app keeps its students. Here they are users who log in.
// `code` is what a student is found by besides their name: their email.

const FIELDS = {
  id: true,
  name: true,
  email: true,
  grade: true,
  active: true,
  teacherId: true,
  isOnHold: true,
  holdReason: true,
  holdUntil: true,
  teacher: { select: { name: true } },
} satisfies Prisma.UserSelect

type Loaded = Prisma.UserGetPayload<{ select: typeof FIELDS }>

const toStudent = ({ email, isOnHold, holdReason, holdUntil, ...student }: Loaded) => {
  const onHold = isActiveHold({ isOnHold, holdUntil })
  return { ...student, code: email, onHold, holdReason: onHold ? holdReason : null, holdUntil: onHold ? holdUntil : null }
}
export type Student = ReturnType<typeof toStudent>

/** The code in the one way it is stored, or what is wrong with it. */
export function cleanCode(value: string): { code: string; problem?: undefined } | { code?: undefined; problem: string } {
  const code = cleanEmail(value)
  return code ? { code } : { problem: 'That email is not valid' }
}
export const CODE_USED = 'Someone already uses that email.'

export type StudentFilter = 'all' | 'hold' | 'inactive'

function matching(q: string, filter: StudentFilter): Prisma.UserWhereInput {
  const contains = containing(q)
  return {
    role: 'student',
    active: filter !== 'inactive',
    ...(q && { OR: [{ name: contains }, { email: contains }] }),
    ...(filter === 'hold' && { isOnHold: true, AND: { OR: [{ holdUntil: null }, { holdUntil: { gt: new Date() } }] } }),
  }
}

export async function findStudents(db: Db, q: string, filter: StudentFilter, skip: number, take: number) {
  const where = matching(q, filter)
  const [total, students] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({ where, orderBy: [{ name: 'asc' }, { id: 'asc' }], select: FIELDS, skip, take }),
  ])
  return { total, students: students.map(toStudent) }
}

export const countOnHold = (db: Db) => db.user.count({ where: matching('', 'hold') })

export async function getStudent(db: Db, id: string): Promise<Student | null> {
  const student = await db.user.findFirst({ where: { id, role: 'student' }, select: FIELDS })
  return student && toStudent(student)
}

/** Everyone who has one of these codes, whatever they are. Only `student` people can be changed by an import. */
export async function findByCodes(db: Db, codes: string[]) {
  const students = await db.user.findMany({ where: { email: { in: codes } }, select: { ...FIELDS, role: true } })
  return students.map(({ role, ...student }) => ({ ...toStudent(student), isStudent: role === 'student' }))
}

/** Nobody else can change these students until the transaction is over. NO KEY: new passes for them don't have to wait. */
export async function lockStudents(db: Db, ids: string[]) {
  if (ids.length === 0) return
  await db.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ANY(${ids}) ORDER BY "id" FOR NO KEY UPDATE`
}

export type StudentDetails = { name: string; code: string; grade: string | null; teacherId: string | null }

const toData = ({ code, ...details }: StudentDetails) => ({ ...details, email: code })

export type NewStudent = { row: Prisma.UserCreateManyInput; password: string | null }

/** Ready to save, with a one-time password. */
export async function newStudent(details: StudentDetails): Promise<NewStudent> {
  const { password, hash } = await oneTimePassword()
  return { row: { ...toData(details), role: 'student', password: hash, passwordExpiresAt: oneTimeUntil('student'), mustChangePassword: true }, password }
}

export async function insertStudents(db: Db, students: NewStudent[]) {
  await db.user.createMany({ data: students.map((student) => student.row) })
}

export async function saveStudent(db: Db, id: string, details: StudentDetails) {
  await db.user.update({ where: { id }, data: toData(details) })
}

/** Many at once, for an import. One query, because 2000 separate ones take too long. */
export async function saveStudents(db: Db, students: { id: string; details: StudentDetails }[]) {
  const rows = JSON.stringify(students.map(({ id, details }) => ({ id, ...details })))
  await db.$executeRaw`
    UPDATE "User" s SET "name" = r."name", "grade" = r."grade", "teacherId" = r."teacherId", "updatedAt" = now() AT TIME ZONE 'UTC'
    FROM jsonb_to_recordset(${rows}::jsonb) AS r("id" text, "name" text, "grade" text, "teacherId" text)
    WHERE s."id" = r."id"`
}

export async function setStudentActive(db: Db, id: string, active: boolean) {
  await db.user.update({ where: { id }, data: { active, tokenVersion: { increment: 1 } } })
}

export async function setHold(db: Db, id: string, hold: { reason: string; until: Date | null; byId: string } | null) {
  await db.user.update({
    where: { id },
    data: {
      isOnHold: hold !== null,
      holdReason: hold?.reason ?? null,
      holdAt: hold && new Date(),
      holdUntil: hold?.until ?? null,
      holdById: hold?.byId ?? null,
    },
  })
}

const SEARCH_FIELDS = {
  id: true,
  name: true,
  email: true,
  teacherId: true,
  isOnHold: true,
  holdReason: true,
  holdUntil: true,
} satisfies Prisma.UserSelect

const openPass = () => ({ where: openToday(), select: FOUND_PASS_FIELDS, take: 1 })

/**
 * For teachers: any active student in the school, but only their name, their email, and
 * whether they are out or on hold. Why they are on hold is only for their own teacher.
 */
export async function searchStudents(db: Db, user: { id: string; role: Role }, q: string | null, take: number) {
  const students = await db.user.findMany({
    where: q === null ? { role: 'student', active: true, teacherId: user.id } : matching(q, 'all'),
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: { ...SEARCH_FIELDS, passes: openPass() },
    take,
  })
  return students.map((student) => {
    const onHold = isActiveHold(student)
    const mayKnowWhy = user.role === 'admin' || student.teacherId === user.id
    const [pass] = student.passes
    return {
      id: student.id,
      name: student.name,
      code: student.email,
      onHold,
      holdReason: onHold && mayKnowWhy ? student.holdReason : null,
      pass: pass ? foundPass(pass) : null,
    }
  })
}
