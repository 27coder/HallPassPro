import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { requireRole, requireUser } from '@/lib/session'

export async function GET() {
  const { user, error } = await requireUser()
  if (error) return error

  const destinations = await prisma.destination.findMany({
    orderBy: { name: 'asc' },
    include: {
      passes: {
        where: { status: { in: ['in_transit_out', 'at_destination'] } },
        select: { id: true, status: true },
      },
    },
  })

  return NextResponse.json(
    destinations.map((d) => ({
      id: d.id,
      name: d.name,
      room: d.room,
      capacity: d.capacity,
      maxVisitMin: d.maxVisitMin,
      isOpen: d.isOpen,
      inTransitCount: d.passes.filter((p) => p.status === 'in_transit_out').length,
      checkedInCount: d.passes.filter((p) => p.status === 'at_destination').length,
      occupancy: d.passes.length,
    }))
  )
}

export async function PUT(req: NextRequest) {
  const { user, error } = await requireRole('destination', 'admin')
  if (error) return error

  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const destId = user.role === 'destination' ? user.destinationId : body.destinationId
  if (!destId) return NextResponse.json({ error: 'Destination ID required' }, { status: 400 })

  const data: any = {}
  if (typeof body.isOpen === 'boolean') data.isOpen = body.isOpen
  if (typeof body.capacity === 'number' && user.role === 'admin') {
    data.capacity = Math.max(1, Math.min(30, Math.floor(body.capacity)))
  }

  const updated = await prisma.destination.update({ where: { id: destId }, data })
  return NextResponse.json(updated)
}
