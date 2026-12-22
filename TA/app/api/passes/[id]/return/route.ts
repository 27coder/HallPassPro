import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { requireRole } from '@/lib/session'

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { user, error } = await requireRole('teacher', 'admin')
  if (error) return error

  const pass = await prisma.pass.findUnique({
    where: { id: params.id },
    include: { student: true },
  })
  if (!pass || (pass.status !== 'active' && pass.status !== 'recalled')) {
    return NextResponse.json({ error: 'Pass is not active' }, { status: 400 })
  }

  if (user.role === 'teacher' && pass.teacherId !== user.id && pass.student.teacherId !== user.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  await prisma.pass.update({
    where: { id: params.id },
    data: { status: 'returned', returnedAt: new Date(), returnedById: user.id },
  })

  await prisma.auditLog.create({
    data: {
      action: 'pass_returned',
      actorId: user.id,
      targetId: pass.id,
      details: `Marked ${pass.student.name} returned from ${pass.to}`,
    },
  })

  return NextResponse.json({ message: 'Pass returned' })
}
