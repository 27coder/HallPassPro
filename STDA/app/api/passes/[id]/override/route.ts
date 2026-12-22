import { NextRequest, NextResponse } from 'next/server'
import { isUniqueViolation, prisma } from '@/lib/db'
import { cleanText } from '@/lib/sanitize'
import { requireRole } from '@/lib/session'

const ALLOWED = ['in_transit_out', 'at_destination', 'returning', 'returned', 'denied', 'recalled'] as const

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { user, error } = await requireRole('admin')
  if (error) return error

  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const newStatus = body.status
  if (!ALLOWED.includes(newStatus)) {
    return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
  }

  const reason = cleanText(body.reason, 250) || 'Admin override'
  const pass = await prisma.pass.findUnique({ where: { id: params.id }, include: { student: true } })
  if (!pass) return NextResponse.json({ error: 'Pass not found' }, { status: 404 })

  const now = new Date()
  const data: any = {
    status: newStatus,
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
    data.returnedAt = now
    data.returnedById = user.id
  } else {
    data.returnedAt = null
    data.returnedById = null
    data.closedAutomatically = false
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
