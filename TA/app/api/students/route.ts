import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { cleanText, isActiveHold } from '@/lib/sanitize'

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (session.user.role !== 'teacher' && session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  const where = session.user.role === 'teacher' ? { teacherId: session.user.id } : {}
  const students = await prisma.student.findMany({
    where,
    orderBy: { name: 'asc' },
    include: {
      teacher: { select: { name: true, room: true } },
      holdBy: { select: { name: true } },
      passes: {
        where: { status: { in: ['active', 'recalled'] } },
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

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
  }

  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const name = cleanText(body.name, 80)
  const studentNumber = cleanText(body.studentNumber, 30)
  const grade = cleanText(body.grade, 20) || null

  if (!name || !studentNumber) {
    return NextResponse.json({ error: 'Name and Student ID are required' }, { status: 400 })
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
  } catch {
    return NextResponse.json({ error: 'Student ID already exists' }, { status: 409 })
  }
}
