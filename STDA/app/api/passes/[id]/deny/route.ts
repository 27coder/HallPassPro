import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await getServerSession(authOptions)
  if (!session || (session.user.role !== 'teacher' && session.user.role !== 'admin')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const pass = await prisma.pass.findUnique({ where: { id: params.id }, include: { student: true, destination: true } })
  if (!pass || pass.status !== 'pending') {
    return NextResponse.json({ error: 'Pass is not pending' }, { status: 400 })
  }

  if (session.user.role === 'teacher' && pass.student.teacherId !== session.user.id && pass.teacherId !== session.user.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  await prisma.pass.update({
    where: { id: params.id },
    data: { status: 'denied', deniedAt: new Date(), teacherId: pass.teacherId ?? session.user.id },
  })

  await prisma.auditLog.create({
    data: {
      action: 'pass_denied',
      actorId: session.user.id,
      targetId: pass.id,
      details: `Denied ${pass.student.name}'s request to ${pass.destination.name}`,
    },
  })

  return NextResponse.json({ message: 'Pass denied' })
}
