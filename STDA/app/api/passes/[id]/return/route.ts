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
    include: { student: true, destination: true },
  })
  const pass = stored && asOfToday(stored)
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
