import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { requireRole } from '@/lib/session'
import { getStudent } from '@/lib/students'

/** What a student sees about themselves. */
export async function GET() {
  const { user, error } = await requireRole('student')
  if (error) return error
  const student = await getStudent(prisma, user.id)
  if (!student) return NextResponse.json({ error: 'Please log in again.' }, { status: 401 })

  const { name, grade, teacherId, teacher, onHold, holdReason, holdUntil } = student
  return NextResponse.json({ name, grade, teacherId, teacher: teacher?.name ?? null, onHold, holdReason, holdUntil })
}
