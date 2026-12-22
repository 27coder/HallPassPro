import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { asOfToday } from '@/lib/passes'
import { isActiveHold } from '@/lib/sanitize'
import { isId } from '@/lib/security/input'
import { requireWrite } from '@/lib/session'

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { user, error } = await requireWrite(req, 'teacher', 'admin')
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
  if (!pass || pass.status !== 'pending') {
    return NextResponse.json({ error: 'Pass is not pending' }, { status: 400 })
  }

  if (user.role === 'teacher') {
    if (pass.student.teacherId !== user.id && pass.teacherId !== user.id) {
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
    data: {
      status: 'approved',
      approvedAt: new Date(),
      approvedById: user.id,
      teacherId: pass.teacherId ?? user.id,
    },
  })

  await prisma.auditLog.create({
    data: {
      action: 'pass_approved',
      actorId: user.id,
      targetId: id,
      details: `Approved pass for ${pass.student.name} (Room ${pass.fromRoom} → ${pass.to})`,
    },
  })

  return NextResponse.json({ message: 'Pass approved' }, { status: 200 })
}
