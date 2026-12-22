import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isUniqueViolation, prisma } from '@/lib/db'
import { isFromEarlierDay, isOpen } from '@/lib/passes'
import { cleanText } from '@/lib/sanitize'
import { isId, readJson, text } from '@/lib/security/input'
import { requireWrite } from '@/lib/session'

const ALLOWED = ['in_transit_out', 'at_destination', 'returning', 'returned', 'denied', 'recalled'] as const

const Body = z.object({ status: z.enum(ALLOWED, { error: 'Invalid status' }), reason: text('Reason').nullish() })

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { user, error } = await requireWrite(req, 'admin')
  if (error) return error
  if (!isId(params.id)) return NextResponse.json({ error: 'Invalid pass ID' }, { status: 400 })

  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody

  const newStatus = body.status

  const reason = cleanText(body.reason, 250) || 'Admin override'
  const pass = await prisma.pass.findUnique({ where: { id: params.id }, include: { student: true } })
  if (!pass) return NextResponse.json({ error: 'Pass not found' }, { status: 404 })
  // It would count as left open again straight away.
  const earlierDay = isFromEarlierDay(pass)
  if (earlierDay && isOpen(newStatus)) {
    return NextResponse.json({ error: 'This pass is from an earlier day. A new pass is needed.' }, { status: 409 })
  }

  const now = new Date()
  const data: any = {
    status: newStatus,
    closedAutomatically: false,
    overriddenById: user.id,
    overrideReason: reason,
    overriddenAt: now,
  }
  if (newStatus === 'in_transit_out' && !pass.approvedAt) {
    data.approvedAt = now
    data.approvedById = user.id
  }
  if (newStatus === 'at_destination' && !pass.arrivedAt) data.arrivedAt = now
  if (newStatus === 'returning' && !pass.departedDestAt) data.departedDestAt = now
  if (newStatus === 'denied') {
    data.deniedAt = now
    data.deniedById = user.id
  } else if (newStatus === 'returned') {
    // The student is back, but on an earlier day nobody noted when.
    if (!earlierDay) data.returnedAt = now
    data.returnedById = user.id
  } else {
    data.returnedAt = null
    data.returnedById = null
  }

  let updated
  try {
    updated = await prisma.pass.update({ where: { id: params.id }, data })
  } catch (e) {
    if (!isUniqueViolation(e)) throw e
    return NextResponse.json(
      { error: `${pass.student.name} already has another open pass. Close that one first.` },
      { status: 409 }
    )
  }

  await prisma.auditLog.create({
    data: {
      action: 'pass_override',
      actorId: user.id,
      targetId: pass.id,
      details: `Overrode ${pass.student.name}'s pass (${pass.status} → ${newStatus}): ${reason}`,
    },
  })

  return NextResponse.json(updated)
}
