import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { asOfToday } from '@/lib/passes'
import { isId } from '@/lib/security/input'
import { requireWrite } from '@/lib/session'

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { user, error } = await requireWrite(req, 'student', 'teacher', 'admin')
  if (error) return error

  const id = params.id
  if (!isId(id)) {
    return NextResponse.json({ error: 'Invalid pass ID' }, { status: 400 })
  }

  const stored = await prisma.pass.findUnique({
    where: { id },
    include: { student: true },
  })
  const pass = stored && asOfToday(stored)
  if (!pass || (pass.status !== 'approved' && pass.status !== 'recalled')) {
    return NextResponse.json({ error: 'Only active passes can be returned' }, { status: 400 })
  }

  if (user.role === 'student' && pass.studentId !== user.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  // A recall is only cleared by staff, who can see that the student is back
  if (user.role === 'student' && pass.status === 'recalled') {
    return NextResponse.json(
      { error: 'This pass was recalled. A teacher or admin must confirm your return.' },
      { status: 403 }
    )
  }

  if (user.role === 'teacher') {
    if (pass.student.teacherId !== user.id && pass.teacherId !== user.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
    }
  }

  await prisma.pass.update({
    where: { id },
    data: { status: 'returned', returnedAt: new Date(), returnedById: user.id },
  })

  await prisma.auditLog.create({
    data: {
      action: 'pass_returned',
      actorId: user.id,
      targetId: id,
      details: `Marked ${pass.student.name} returned from ${pass.to}`,
    },
  })

  return NextResponse.json({ message: 'Pass returned' }, { status: 200 })
}
