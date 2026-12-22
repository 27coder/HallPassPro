import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { requireRole } from '@/lib/session'

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { user, error } = await requireRole('teacher', 'admin')
  if (error) return error

  const pass = await prisma.pass.findUnique({
    where: { id: params.id },
    include: { student: true, destination: true },
  })
  if (!pass || !['in_transit_out', 'at_destination', 'returning', 'recalled'].includes(pass.status)) {
    return NextResponse.json({ error: 'Pass cannot be marked returned' }, { status: 400 })
  }

  if (user.role === 'teacher' && pass.student.teacherId !== user.id && pass.teacherId !== user.id) {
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
      details: `Confirmed ${pass.student.name} returned to Room ${pass.fromRoom} from ${pass.destination.name}`,
    },
  })

  return NextResponse.json({ message: 'Return confirmed' })
}
