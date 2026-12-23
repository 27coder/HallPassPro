import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { lockedEmails } from '@/lib/accounts'
import { STUDENTS_LOG_IN } from '@/lib/app-config'
import { prisma } from '@/lib/db'
import { refuse } from '@/lib/respond'
import { cleanText } from '@/lib/sanitize'
import { id, readJson, text } from '@/lib/security/input'
import { requireRole, requireWrite } from '@/lib/session'
import { addStudent } from '@/lib/student-admin'
import { findStudents, type StudentFilter } from '@/lib/students'

const PAGE = 50
const FILTERS: string[] = ['all', 'hold', 'inactive'] satisfies StudentFilter[]

export async function GET(req: NextRequest) {
  const { error } = await requireRole('admin')
  if (error) return error

  const params = req.nextUrl.searchParams
  const filter = params.get('filter') ?? 'all'
  const page = Number(params.get('page') ?? 1)
  if (!FILTERS.includes(filter)) return refuse('Unknown filter')
  if (!Number.isInteger(page) || page < 1 || page > 10_000) return refuse('Unknown page')

  const q = cleanText(params.get('q'), 80)
  const { total, students } = await findStudents(prisma, q, filter as StudentFilter, (page - 1) * PAGE, PAGE)
  const locked = STUDENTS_LOG_IN ? await lockedEmails(students.map((student) => student.code)) : new Set<string>()
  return NextResponse.json({
    total,
    pages: Math.max(1, Math.ceil(total / PAGE)),
    students: students.map((student) => ({ ...student, locked: locked.has(student.code) })),
  })
}

const Body = z.object({
  name: text('Name'),
  code: text('Student ID or email'),
  grade: text('Grade').nullish(),
  teacherId: id('That teacher is not valid').nullish(),
})

/** Where students log in, the answer has a one-time password. It isn't shown again. */
export async function POST(req: NextRequest) {
  const { user, error } = await requireWrite(req, 'admin')
  if (error) return error
  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody

  const result = await addStudent(body, user.id)
  return 'code' in result ? NextResponse.json(result, { status: 201 }) : refuse(result.message, result.status)
}
