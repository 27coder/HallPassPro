import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { requireRole } from '@/lib/session'

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { user, error } = await requireRole('destination', 'admin')
  if (error) return error

  const pass = await prisma.pass.findUnique({
    where: { id: params.id },
    include: { student: true, destination: true },
  })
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
