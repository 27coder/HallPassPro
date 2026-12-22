import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isUniqueViolation, prisma } from '@/lib/db'
import { openToday } from '@/lib/passes'
import { cleanText, isActiveHold } from '@/lib/sanitize'
import { id, readJson, text } from '@/lib/security/input'
import { requireRole, requireWrite } from '@/lib/session'

export async function GET() {
  const { user, error } = await requireRole('teacher', 'admin')
  if (error) return error

  const where = user.role === 'teacher' ? { teacherId: user.id } : {}
  const students = await prisma.student.findMany({
    where,
    orderBy: { name: 'asc' },
    include: {
      teacher: { select: { name: true, room: true } },
      holdBy: { select: { name: true } },
      passes: {
        where: openToday(),
        select: { id: true, to: true, status: true },
        take: 1,
      },
      _count: { select: { passes: true } },
    },
  })

  return NextResponse.json(
    students.map((s) => ({
      ...s,
      activeHold: isActiveHold(s),
    }))
  )
}

const Body = z.object({
  name: text('Name'),
  studentNumber: text('Student ID'),
  grade: text('Grade').nullish(),
  teacherId: id('That teacher is not valid').nullish(),
})

export async function POST(req: NextRequest) {
  const { user, error } = await requireWrite(req, 'admin')
  if (error) return error

  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody

  const name = cleanText(body.name, 80)
  const studentNumber = cleanText(body.studentNumber, 30)
  const grade = cleanText(body.grade, 20) || null

  if (!name || !studentNumber) {
    return NextResponse.json({ error: 'Name and Student ID are required' }, { status: 400 })
  }

  if (body.teacherId) {
    const teacher = await prisma.user.findUnique({ where: { id: body.teacherId }, select: { role: true } })
    if (teacher?.role !== 'teacher') {
      return NextResponse.json({ error: 'Teacher not found' }, { status: 404 })
    }
  }

  try {
    const student = await prisma.student.create({
      data: {
        name,
        studentNumber,
        grade,
        teacherId: body.teacherId || null,
      },
    })
    return NextResponse.json(student, { status: 201 })
  } catch (e) {
    if (!isUniqueViolation(e)) throw e
    return NextResponse.json({ error: 'Student ID already exists' }, { status: 409 })
  }
}
