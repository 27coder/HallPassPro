import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await getServerSession(authOptions)
  if (!session || (session.user.role !== 'destination' && session.user.role !== 'admin')) {
    return NextResponse.json({ error: 'Only destination staff or admin can check in' }, { status: 403 })
  }

  const pass = await prisma.pass.findUnique({
    where: { id: params.id },
    include: { student: true, destination: true },
  })
  if (!pass || pass.status !== 'in_transit_out') {
    return NextResponse.json({ error: 'Student is not currently in transit to this destination' }, { status: 400 })
  }

  if (session.user.role === 'destination' && pass.destinationId !== session.user.destinationId) {
    return NextResponse.json({ error: 'Pass is for a different destination' }, { status: 403 })
  }

  await prisma.pass.update({
    where: { id: params.id },
    data: { status: 'at_destination', arrivedAt: new Date() },
  })

  await prisma.auditLog.create({
    data: {
      action: 'dest_checkin',
      actorId: session.user.id,
      targetId: pass.id,
      details: `${pass.student.name} checked in at ${pass.destination.name}`,
    },
  })

  return NextResponse.json({ message: 'Checked in at destination' })
}
