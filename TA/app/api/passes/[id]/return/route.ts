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

  const pass = await prisma.pass.findUnique({
    where: { id: params.id },
    include: { student: true },
  })
  if (!pass || (pass.status !== 'active' && pass.status !== 'recalled')) {
    return NextResponse.json({ error: 'Pass is not active' }, { status: 400 })
  }

  if (session.user.role === 'teacher' && pass.teacherId !== session.user.id && pass.student.teacherId !== session.user.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  await prisma.pass.update({
    where: { id: params.id },
    data: { status: 'returned', returnedAt: new Date() },
  })

  await prisma.auditLog.create({
    data: {
      action: 'pass_returned',
      actorId: session.user.id,
      targetId: pass.id,
      details: `Marked ${pass.student.name} returned from ${pass.to}`,
    },
  })

  return NextResponse.json({ message: 'Pass returned' })
}
