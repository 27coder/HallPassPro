import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { cleanText } from '@/lib/sanitize'

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await getServerSession(authOptions)
  if (!session || (session.user.role !== 'destination' && session.user.role !== 'admin')) {
    return NextResponse.json({ error: 'Only destination staff or admin can send student back' }, { status: 403 })
  }

  let destinationNote: string | null = null
  try {
    const body = await req.json()
    if (body?.destinationNote) destinationNote = cleanText(body.destinationNote, 250)
  } catch {
    // optional body
  }

  const pass = await prisma.pass.findUnique({
    where: { id: params.id },
    include: { student: true, destination: true },
  })
  if (!pass || (pass.status !== 'at_destination' && pass.status !== 'recalled')) {
    return NextResponse.json({ error: 'Student is not checked in at this destination' }, { status: 400 })
  }

  if (session.user.role === 'destination' && pass.destinationId !== session.user.destinationId) {
    return NextResponse.json({ error: 'Pass is for a different destination' }, { status: 403 })
  }

  await prisma.pass.update({
    where: { id: params.id },
    data: {
      status: 'returning',
      departedDestAt: new Date(),
      destinationNote: destinationNote ?? pass.destinationNote,
    },
  })

  await prisma.auditLog.create({
    data: {
      action: 'dest_sendback',
      actorId: session.user.id,
      targetId: pass.id,
      details: `${pass.student.name} left ${pass.destination.name} returning to Room ${pass.fromRoom}${destinationNote ? ` (${destinationNote})` : ''}`,
    },
  })

  return NextResponse.json({ message: 'Student heading back to class' })
}
