import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/db'
import { asOfToday } from '@/lib/passes'
import { cleanText } from '@/lib/sanitize'
import { isId, readJson, text } from '@/lib/security/input'
import { requireWrite } from '@/lib/session'

// The note, and so the whole body, is optional.
const Body = z.object({ destinationNote: text('Note').nullish() }).optional()

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { user, error } = await requireWrite(req, 'destination', 'admin')
  if (error) return error
  if (!isId(params.id)) return NextResponse.json({ error: 'Invalid pass ID' }, { status: 400 })

  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody
  const destinationNote = cleanText(body?.destinationNote, 250) || null

  const stored = await prisma.pass.findUnique({
    where: { id: params.id },
    include: { student: true, destination: true },
  })
  const pass = stored && asOfToday(stored)
  if (!pass || (pass.status !== 'at_destination' && pass.status !== 'recalled')) {
    return NextResponse.json({ error: 'Student is not checked in at this destination' }, { status: 400 })
  }

  if (user.role === 'destination' && pass.destinationId !== user.destinationId) {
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
      actorId: user.id,
      targetId: pass.id,
      details: `${pass.student.name} left ${pass.destination.name} returning to Room ${pass.fromRoom}${destinationNote ? ` (${destinationNote})` : ''}`,
    },
  })

  return NextResponse.json({ message: 'Student heading back to class' })
}
