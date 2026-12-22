import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { asOfToday } from '@/lib/passes'
import { isId } from '@/lib/security/input'
import { requireWrite } from '@/lib/session'

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { user, error } = await requireWrite(req, 'teacher', 'admin')
  if (error) return error
  if (!isId(params.id)) return NextResponse.json({ error: 'Invalid pass ID' }, { status: 400 })

  const stored = await prisma.pass.findUnique({
    where: { id: params.id },
    include: { student: true },
  })
  const pass = stored && asOfToday(stored)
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
