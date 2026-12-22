import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { cleanText } from '@/lib/sanitize'
import { requireRole } from '@/lib/session'
import { searchStudents } from '@/lib/students'
import { MOST_FOUND } from '@/lib/view'

const MOST_OWN = 500

/**
 * With ?q= any student in the school: one more than is shown, so the screen knows when there are
 * more. Without it, the teacher's own students.
 */
export async function GET(req: NextRequest) {
  const { user, error } = await requireRole('teacher', 'admin')
  if (error) return error

  const typed = req.nextUrl.searchParams.get('q')
  if (typed === null) return NextResponse.json(await searchStudents(prisma, user, null, MOST_OWN))

  const q = cleanText(typed, 80)
  return NextResponse.json(q.length < 2 ? [] : await searchStudents(prisma, user, q, MOST_FOUND + 1))
}
