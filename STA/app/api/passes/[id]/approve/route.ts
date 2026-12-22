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

  const id = params.id
  if (!id || id.length < 4) {
    return NextResponse.json({ error: 'Invalid pass ID' }, { status: 400 })
  }

  const pass = await prisma.pass.findUnique({
    where: { id },
    include: { student: true },
  })
  if (!pass || pass.status !== 'pending') {
    return NextResponse.json({ error: 'Pass is not pending' }, { status: 400 })
  }

  if (session.user.role === 'teacher') {
    if (pass.student.teacherId !== session.user.id && pass.teacherId !== session.user.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
    }
    if (isActiveHold(pass.student)) {
      return NextResponse.json(
        { error: 'Student is on an admin hold. Only an admin can override and approve.' },
        { status: 403 }
      )
    }
  }

  await prisma.pass.update({
    where: { id },
    data: { status: 'approved', approvedAt: new Date(), teacherId: pass.teacherId ?? session.user.id },
  })

  await prisma.auditLog.create({
    data: {
      action: 'pass_approved',
      actorId: session.user.id,
      targetId: id,
      details: `Approved pass for ${pass.student.name} (Room ${pass.fromRoom} → ${pass.to})`,
    },
  })

  return NextResponse.json({ message: 'Pass approved' }, { status: 200 })
}
