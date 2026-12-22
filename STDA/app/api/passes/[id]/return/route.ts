import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await getServerSession(authOptions)
  if (!session || (session.user.role !== 'teacher' && session.user.role !== 'admin')) {
    return NextResponse.json({ error: 'Teacher or admin confirms classroom return' }, { status: 403 })
  }

  const pass = await prisma.pass.findUnique({
    where: { id: params.id },
    include: { student: true, destination: true },
  })
  if (!pass || !['in_transit_out', 'at_destination', 'returning', 'recalled'].includes(pass.status)) {
    return NextResponse.json({ error: 'Pass cannot be marked returned' }, { status: 400 })
  }

  if (session.user.role === 'teacher' && pass.student.teacherId !== session.user.id && pass.teacherId !== session.user.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  await prisma.pass.update({
    where: { id: params.id },
    data: { status: 'returned', returnedAt: new Date() },
  })

  await prisma.auditLog.create({
    data: {
      action: 'pass_returned',
      actorId: session.user.id,
      targetId: pass.id,
      details: `Confirmed ${pass.student.name} returned to Room ${pass.fromRoom} from ${pass.destination.name}`,
    },
  })

  return NextResponse.json({ message: 'Return confirmed' })
}
