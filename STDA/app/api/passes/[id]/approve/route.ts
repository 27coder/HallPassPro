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
  if (!isId(params.id)) return NextResponse.json({ error: 'Invalid pass ID' }, { status: 400 })

  const stored = await prisma.pass.findUnique({
    where: { id: params.id },
    include: { student: true, destination: true },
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
      return NextResponse.json({ error: 'Student is on an admin hold. Only admin can override.' }, { status: 403 })
    }
  }

  await prisma.pass.update({
    where: { id: params.id },
    data: {
      status: 'in_transit_out',
      approvedAt: new Date(),
      approvedById: user.id,
      teacherId: pass.teacherId ?? user.id,
    },
  })

  await prisma.auditLog.create({
    data: {
      action: 'pass_approved',
      actorId: user.id,
      targetId: pass.id,
      details: `Approved ${pass.student.name} → ${pass.destination.name} (now in transit)`,
    },
  })

  return NextResponse.json({ message: 'Approved — student is in transit' })
}
