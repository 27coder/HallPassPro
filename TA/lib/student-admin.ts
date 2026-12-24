import 'server-only'
import { setImmediate } from 'timers/promises'
import type { Refused } from './change-pass'
import { STUDENT_CODE } from './app-config'
import { parseCsv } from './csv'
import { isUniqueViolation, prisma, TRANSACTION, type Db } from './db'
import { cleanText } from './sanitize'
import { DEMO_LOGIN_FIXED, isDemoLogin } from './security/demo'
import { checkRows, readRows, type RawRow } from './student-import'
import {
  cleanCode,
  CODE_USED,
  findByCodes,
  getStudent,
  insertStudents,
  lockStudents,
  newStudent,
  saveStudent,
  saveStudents,
  setHold,
  setStudentActive,
  type NewStudent,
  type StudentDetails,
} from './students'

// What an admin does with students. How each app stores them is in students.ts.

export type StudentInput = { name: string; code: string; grade?: string | null; teacherId?: string | null }

const NOT_FOUND: Refused = { message: 'Student not found', status: 404 }
const USED: Refused = { message: CODE_USED, status: 409 }

/** The details as they are saved, or what is wrong. A teacher who was already there may be inactive by now. */
async function clean(db: Db, input: StudentInput, currentTeacherId?: string | null) {
  const name = cleanText(input.name, 80)
  const { code, problem } = cleanCode(input.code)
  if (!name) return { problem: 'Name is required' }
  if (code === undefined) return { problem }

  const teacherId = input.teacherId || null
  let teacherName = 'nobody'
  if (teacherId && teacherId !== currentTeacherId) {
    const teacher = await db.user.findUnique({ where: { id: teacherId }, select: { name: true, role: true, active: true } })
    if (teacher?.role !== 'teacher' || !teacher.active) return { problem: 'Teacher not found' }
    teacherName = teacher.name
  }
  return { teacherName, details: { name, code, grade: cleanText(input.grade, 20) || null, teacherId } satisfies StudentDetails }
}

export async function addStudent(
  input: StudentInput,
  adminId: string,
): Promise<Refused | { code: string; password: string | null }> {
  try {
    return await prisma.$transaction(async (tx) => {
      const { details, problem } = await clean(tx, input)
      if (!details) return { message: problem, status: 400 as const }
      const student = await newStudent(details)
      await insertStudents(tx, [student])
      await tx.auditLog.create({
        data: { action: 'student_added', actorId: adminId, details: `Added student ${details.name} (${details.code})` },
      })
      return { code: details.code, password: student.password }
    }, TRANSACTION)
  } catch (error) {
    if (!isUniqueViolation(error)) throw error
    return USED
  }
}

/** Students are never deleted, because their old passes stay. They are deactivated. */
export async function updateStudent(
  id: string,
  change: { details: StudentInput } | { active: boolean },
  adminId: string,
): Promise<Refused | null> {
  try {
    return await prisma.$transaction(async (tx) => {
      const student = await getStudent(tx, id)
      if (!student) return NOT_FOUND
      if (isDemoLogin(student.code)) return { message: DEMO_LOGIN_FIXED, status: 403 }

      if ('active' in change) {
        if (student.active === change.active) return null
        await setStudentActive(tx, id, change.active)
        await tx.auditLog.create({
          data: {
            action: change.active ? 'student_reactivated' : 'student_deactivated',
            actorId: adminId,
            targetId: id,
            details: `${change.active ? 'Reactivated' : 'Deactivated'} student ${student.name}`,
          },
        })
        return null
      }

      const { details, teacherName, problem } = await clean(tx, change.details, student.teacherId)
      if (!details) return { message: problem, status: 400 }
      const words = [
        student.name !== details.name && `name ${student.name} → ${details.name}`,
        student.code !== details.code && `${STUDENT_CODE.label} ${student.code} → ${details.code}`,
        student.grade !== details.grade && `grade ${student.grade ?? 'none'} → ${details.grade ?? 'none'}`,
        student.teacherId !== details.teacherId && `teacher ${student.teacher?.name ?? 'nobody'} → ${teacherName}`,
      ].filter(Boolean)
      if (words.length === 0) return null
      await saveStudent(tx, id, details)
      await tx.auditLog.create({
        data: {
          action: 'student_changed',
          actorId: adminId,
          targetId: id,
          details: `Changed student ${student.name}: ${words.join(', ')}`,
        },
      })
      return null
    }, TRANSACTION)
  } catch (error) {
    if (!isUniqueViolation(error)) throw error
    return USED
  }
}

export async function changeHold(
  id: string,
  hold: { reason: string; until: Date | null } | null,
  adminId: string,
): Promise<Refused | null> {
  return prisma.$transaction(async (tx) => {
    const student = await getStudent(tx, id)
    if (!student) return NOT_FOUND
    await setHold(tx, id, hold && { ...hold, byId: adminId })
    await tx.auditLog.create({
      data: {
        action: hold ? 'hold_placed' : 'hold_lifted',
        actorId: adminId,
        targetId: id,
        details: hold ? `Placed ${student.name} on hold: ${hold.reason}` : `Lifted hold on ${student.name}`,
      },
    })
    return null
  }, TRANSACTION)
}

const CHANGED_MEANWHILE = 'Someone else just changed one of these students. Nothing was saved. Please choose the file again.'

/** What would happen with every row, as the database is now. */
async function checkAll(db: Db, rows: RawRow[]) {
  const codes = rows.map((row) => cleanCode(row.code).code).filter((code) => code !== undefined)
  const emails = [...new Set(rows.map((row) => row.teacher.toLowerCase()).filter(Boolean))]
  const [existing, teachers] = await Promise.all([
    findByCodes(db, codes),
    db.user.findMany({
      where: { email: { in: emails }, role: 'teacher', active: true },
      select: { id: true, email: true },
    }),
  ])

  return checkRows(
    rows,
    new Map(existing.map((student) => [student.code, student])),
    new Map(teachers.map((teacher) => [teacher.email, teacher.id])),
    { cleanCode, cleanText },
  ).map((row) =>
    row.result === 'change' && isDemoLogin(row.code)
      ? { ...row, result: 'problem' as const, message: DEMO_LOGIN_FIXED }
      : row,
  )
}

/** Checks a whole CSV file. Only saves it when `save` is true, and then leaves out rows with problems. */
export async function importStudents(csv: string, save: boolean, adminId: string) {
  if (csv.includes('\ufffd')) {
    return { problem: 'Some letters in this file can\'t be read. In Excel, save it as "CSV UTF-8" and try again.' }
  }
  const codeNames = [STUDENT_CODE.csvHeader.toLowerCase(), ...STUDENT_CODE.csvAlso]
  const { table, problem } = parseCsv(csv)
  if (problem !== undefined) return { problem }
  const read = readRows(table, codeNames)
  if (read.problem !== undefined) return { problem: read.problem }

  const checked = await checkAll(prisma, read.rows)
  const rows = checked.map(({ line, name, code, result, message }) => ({ line, name, code, result, message }))
  if (!save) return { rows }

  // Scrambling the passwords is slow, so it comes before the transaction. One at a time, with a
  // pause after each, so that everyone else can go on working.
  const added: NewStudent[] = []
  for (const { result, details } of checked) {
    if (result !== 'new' || !details) continue
    added.push(await newStudent(details))
    await setImmediate()
  }
  const changed = checked.flatMap(({ result, id, details }) =>
    result === 'change' && id && details ? [{ id, details }] : [],
  )
  const log = (action: string, details: string, targetId?: string) => ({ action, actorId: adminId, details, targetId })
  try {
    const refused = await prisma.$transaction(
      async (tx) => {
        await lockStudents(tx, checked.flatMap(({ id }) => id ?? []))
        // Saving would undo what somebody else changed since the check.
        if (JSON.stringify(await checkAll(tx, read.rows)) !== JSON.stringify(checked)) return true

        if (added.length > 0) await insertStudents(tx, added)
        if (changed.length > 0) await saveStudents(tx, changed)
        await tx.auditLog.createMany({
          data: [
            ...checked.flatMap(({ result, name, code, message, id }) => {
              if (result === 'new') return [log('student_added', `Import: added student ${name} (${code})`)]
              return result === 'change' ? [log('student_changed', `Import: changed student ${name} (${code}): ${message}`, id)] : []
            }),
            log('students_imported', `Imported students: ${added.length} added, ${changed.length} changed`),
          ],
        })
        return false
      },
      { ...TRANSACTION, timeout: 60_000 },
    )
    if (refused) return { problem: CHANGED_MEANWHILE }
  } catch (error) {
    if (!isUniqueViolation(error)) throw error
    return { problem: CHANGED_MEANWHILE }
  }

  const names = checked.filter((row) => row.result === 'new')
  const passwords = added.flatMap(({ password }, i) =>
    password ? [{ name: names[i].name, code: names[i].code, password }] : [],
  )
  return { rows, passwords }
}
