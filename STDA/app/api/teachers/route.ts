import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { requireUser } from '@/lib/session'

/** For a student who asks for a pass: the teachers they can choose. */
export async function GET() {
  const { error } = await requireUser()
  if (error) return error
  const teachers = await prisma.user.findMany({
    where: { role: 'teacher', active: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: { id: true, name: true, room: true },
  })
  return NextResponse.json(teachers)
}
