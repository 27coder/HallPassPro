import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { requireRole } from '@/lib/session'

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { user, error } = await requireRole('teacher', 'admin')
  if (error) return error

  const pass = await prisma.pass.findUnique({ where: { id: params.id }, include: { student: true, destination: true } })
  if (!pass || pass.status !== 'pending') {
    return NextResponse.json({ error: 'Pass is not pending' }, { status: 400 })
  }

  if (user.role === 'teacher' && pass.student.teacherId !== user.id && pass.teacherId !== user.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  await prisma.pass.update({
    where: { id: params.id },
    data: {
      status: 'denied',
      deniedAt: new Date(),
      deniedById: user.id,
      teacherId: pass.teacherId ?? user.id,
    },
  })

  await prisma.auditLog.create({
    data: {
      action: 'pass_denied',
      actorId: user.id,
      targetId: pass.id,
      details: `Denied ${pass.student.name}'s request to ${pass.destination.name}`,
    },
  })

  return NextResponse.json({ message: 'Pass denied' })
}
