import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { cleanText } from '@/lib/sanitize'

const ALLOWED = ['in_transit_out', 'at_destination', 'returning', 'returned', 'denied', 'recalled'] as const

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
  }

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
    overriddenById: session.user.id,
    overrideReason: reason,
    overriddenAt: now,
  }
  if (newStatus === 'in_transit_out' && !pass.approvedAt) data.approvedAt = now
  if (newStatus === 'at_destination' && !pass.arrivedAt) data.arrivedAt = now
  if (newStatus === 'returning' && !pass.departedDestAt) data.departedDestAt = now
  if (newStatus === 'returned') data.returnedAt = now
  else if (newStatus !== 'denied') data.returnedAt = null
  if (newStatus === 'denied') data.deniedAt = now

  const updated = await prisma.pass.update({ where: { id: params.id }, data })

  await prisma.auditLog.create({
    data: {
      action: 'pass_override',
      actorId: session.user.id,
      targetId: pass.id,
      details: `Overrode ${pass.student.name}'s pass (${pass.status} → ${newStatus}): ${reason}`,
    },
  })

  return NextResponse.json(updated)
}
