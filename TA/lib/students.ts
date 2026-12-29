import 'server-only'
import type { Prisma, Role } from '@prisma/client'
import { containing, type Db } from './db'
import { openToday, shownStatus } from './passes'
import { cleanText, isActiveHold } from './sanitize'

// How this app keeps its students. Here they are only a list, and never log in.
// `code` is what a student is found by besides their name: the school's own student ID.

const FIELDS = {
  id: true,
  name: true,
  studentNumber: true,
  grade: true,
  active: true,
  teacherId: true,
  isOnHold: true,
  holdReason: true,
  holdUntil: true,
  teacher: { select: { name: true } },
} satisfies Prisma.StudentSelect

type Loaded = Prisma.StudentGetPayload<{ select: typeof FIELDS }>

const toStudent = ({ studentNumber, isOnHold, holdReason, holdUntil, ...student }: Loaded) => {
  const onHold = isActiveHold({ isOnHold, holdUntil })
  return { ...student, code: studentNumber, onHold, holdReason: onHold ? holdReason : null, holdUntil: onHold ? holdUntil : null }
}
export type Student = ReturnType<typeof toStudent>

/** The code in the one way it is stored, or what is wrong with it. Capitals, so that s-1 and S-1 are one student. */
export function cleanCode(value: string): { code: string; problem?: undefined } | { code?: undefined; problem: string } {
  const code = cleanText(value, 30).toUpperCase()
  return code ? { code } : { problem: 'Student ID is required' }
}
export const CODE_USED = 'Another student already has that Student ID.'

export type StudentFilter = 'all' | 'hold' | 'inactive'

function matching(q: string, filter: StudentFilter): Prisma.StudentWhereInput {
  const contains = containing(q)
  return {
    active: filter !== 'inactive',
    ...(q && { OR: [{ name: contains }, { studentNumber: contains }] }),
    ...(filter === 'hold' && { isOnHold: true, AND: { OR: [{ holdUntil: null }, { holdUntil: { gt: new Date() } }] } }),
  }
}

export async function findStudents(db: Db, q: string, filter: StudentFilter, skip: number, take: number) {
  const where = matching(q, filter)
  const [total, students] = await Promise.all([
    db.student.count({ where }),
    db.student.findMany({ where, orderBy: [{ name: 'asc' }, { id: 'asc' }], select: FIELDS, skip, take }),
  ])
  return { total, students: students.map(toStudent) }
}

export const countOnHold = (db: Db) => db.student.count({ where: matching('', 'hold') })

export async function getStudent(db: Db, id: string): Promise<Student | null> {
  const student = await db.student.findUnique({ where: { id }, select: FIELDS })
  return student && toStudent(student)
}

/** Everyone who has one of these codes, whatever they are. Only `student` people can be changed by an import. */
export async function findByCodes(db: Db, codes: string[]) {
  const students = await db.student.findMany({ where: { studentNumber: { in: codes } }, select: FIELDS })
  return students.map((student) => ({ ...toStudent(student), isStudent: true }))
}

/** Nobody else can change these students until the transaction is over. NO KEY: new passes for them don't have to wait. */
export async function lockStudents(db: Db, ids: string[]) {
  if (ids.length === 0) return
  await db.$queryRaw`SELECT "id" FROM "Student" WHERE "id" = ANY(${ids}) ORDER BY "id" FOR NO KEY UPDATE`
}

export type StudentDetails = { name: string; code: string; grade: string | null; teacherId: string | null }

const toData = ({ code, ...details }: StudentDetails) => ({ ...details, studentNumber: code })

export type NewStudent = { row: Prisma.StudentCreateManyInput; password: string | null }

/** Ready to save. The password is only for students who log in, so here there is none. */
export async function newStudent(details: StudentDetails): Promise<NewStudent> {
  return { row: toData(details), password: null }
}

export async function insertStudents(db: Db, students: NewStudent[]) {
  await db.student.createMany({ data: students.map((student) => student.row) })
}

export async function saveStudent(db: Db, id: string, details: StudentDetails) {
  await db.student.update({ where: { id }, data: toData(details) })
}

/** Many at once, for an import. One query, because 2000 separate ones take too long. */
export async function saveStudents(db: Db, students: { id: string; details: StudentDetails }[]) {
  const rows = JSON.stringify(students.map(({ id, details }) => ({ id, ...details })))
  await db.$executeRaw`
    UPDATE "Student" s SET "name" = r."name", "grade" = r."grade", "teacherId" = r."teacherId"
    FROM jsonb_to_recordset(${rows}::jsonb) AS r("id" text, "name" text, "grade" text, "teacherId" text)
    WHERE s."id" = r."id"`
}

export async function setStudentActive(db: Db, id: string, active: boolean) {
  await db.student.update({ where: { id }, data: { active } })
}

export async function setHold(db: Db, id: string, hold: { reason: string; until: Date | null; byId: string } | null) {
  await db.student.update({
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
  studentNumber: true,
  teacherId: true,
  isOnHold: true,
  holdReason: true,
  holdUntil: true,
} satisfies Prisma.StudentSelect

const openPass = () => ({
  where: openToday(),
  select: { id: true, status: true, issuedAt: true, closedAutomatically: true },
  take: 1,
})

/**
 * For teachers: any active student in the school, but only their name, their ID, and whether
 * they are out or on hold. Why they are on hold is only for their own teacher.
 */
export async function searchStudents(db: Db, user: { id: string; role: Role }, q: string | null, take: number) {
  const students = await db.student.findMany({
    where: q === null ? { active: true, teacherId: user.id } : matching(q, 'all'),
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
      code: student.studentNumber,
      onHold,
      holdReason: onHold && mayKnowWhy ? student.holdReason : null,
      pass: pass ? { id: pass.id, status: shownStatus(pass) } : null,
    }
  })
}
