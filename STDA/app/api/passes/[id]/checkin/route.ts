import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { asOfToday } from '@/lib/passes'
import { isId } from '@/lib/security/input'
import { requireWrite } from '@/lib/session'

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { user, error } = await requireWrite(req, 'destination', 'admin')
  if (error) return error
  if (!isId(params.id)) return NextResponse.json({ error: 'Invalid pass ID' }, { status: 400 })

  const stored = await prisma.pass.findUnique({
    where: { id: params.id },
    include: { student: true, destination: true },
  })
  const pass = stored && asOfToday(stored)
  if (!pass || pass.status !== 'in_transit_out') {
    return NextResponse.json({ error: 'Student is not currently in transit to this destination' }, { status: 400 })
  }

  if (user.role === 'destination' && pass.destinationId !== user.destinationId) {
    return NextResponse.json({ error: 'Pass is for a different destination' }, { status: 403 })
  }

  await prisma.pass.update({
    where: { id: params.id },
    data: { status: 'at_destination', arrivedAt: new Date() },
  })

  await prisma.auditLog.create({
    data: {
      action: 'dest_checkin',
      actorId: user.id,
      targetId: pass.id,
      details: `${pass.student.name} checked in at ${pass.destination.name}`,
    },
  })

  return NextResponse.json({ message: 'Checked in at destination' })
}
