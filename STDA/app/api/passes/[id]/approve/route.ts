import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { isActiveHold } from '@/lib/sanitize'

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await getServerSession(authOptions)
  if (!session || (session.user.role !== 'teacher' && session.user.role !== 'admin')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const pass = await prisma.pass.findUnique({
    where: { id: params.id },
    include: { student: true, destination: true },
  })
  if (!pass || pass.status !== 'pending') {
    return NextResponse.json({ error: 'Pass is not pending' }, { status: 400 })
  }

  if (session.user.role === 'teacher') {
    if (pass.student.teacherId !== session.user.id && pass.teacherId !== session.user.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
    }
    if (isActiveHold(pass.student)) {
      return NextResponse.json({ error: 'Student is on an admin hold. Only admin can override.' }, { status: 403 })
    }
  }

  await prisma.pass.update({
    where: { id: params.id },
    data: { status: 'in_transit_out', approvedAt: new Date(), teacherId: pass.teacherId ?? session.user.id },
  })

  await prisma.auditLog.create({
    data: {
      action: 'pass_approved',
      actorId: session.user.id,
      targetId: pass.id,
      details: `Approved ${pass.student.name} → ${pass.destination.name} (now in transit)`,
    },
  })

  return NextResponse.json({ message: 'Approved — student is in transit' })
}
