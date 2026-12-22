import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await getServerSession(authOptions)
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const id = params.id
  if (!id || id.length < 4) {
    return NextResponse.json({ error: 'Invalid pass ID' }, { status: 400 })
  }

  const pass = await prisma.pass.findUnique({
    where: { id },
    include: { student: true },
  })
  if (!pass || (pass.status !== 'approved' && pass.status !== 'recalled')) {
    return NextResponse.json({ error: 'Only active passes can be returned' }, { status: 400 })
  }

  if (session.user.role === 'student' && pass.studentId !== session.user.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  // A recall is only cleared by staff, who can see that the student is back
  if (session.user.role === 'student' && pass.status === 'recalled') {
    return NextResponse.json(
      { error: 'This pass was recalled. A teacher or admin must confirm your return.' },
      { status: 403 }
    )
  }

  if (session.user.role === 'teacher') {
    if (pass.student.teacherId !== session.user.id && pass.teacherId !== session.user.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
    }
  }

  if (!['student', 'teacher', 'admin'].includes(session.user.role)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  await prisma.pass.update({
    where: { id },
    data: { status: 'returned', returnedAt: new Date() },
  })

  await prisma.auditLog.create({
    data: {
      action: 'pass_returned',
      actorId: session.user.id,
      targetId: id,
      details: `Marked ${pass.student.name} returned from ${pass.to}`,
    },
  })

  return NextResponse.json({ message: 'Pass returned' }, { status: 200 })
}
