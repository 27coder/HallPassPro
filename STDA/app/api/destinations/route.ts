import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/db'
import { openToday } from '@/lib/passes'
import { id, readJson } from '@/lib/security/input'
import { requireUser, requireWrite } from '@/lib/session'

export async function GET() {
  const { user, error } = await requireUser()
  if (error) return error

  const destinations = await prisma.destination.findMany({
    orderBy: { name: 'asc' },
    include: {
      passes: {
        where: { ...openToday(), status: { in: ['in_transit_out', 'at_destination'] } },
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

const Body = z.object({
  destinationId: id('Please choose a destination').nullish(),
  isOpen: z.boolean({ error: 'isOpen must be true or false' }).nullish(),
  capacity: z.number({ error: 'Capacity must be a number' }).nullish(),
})

export async function PUT(req: NextRequest) {
  const { user, error } = await requireWrite(req, 'destination', 'admin')
  if (error) return error

  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody

  const destId = user.role === 'destination' ? user.destinationId : body.destinationId
  if (!destId) return NextResponse.json({ error: 'Destination ID required' }, { status: 400 })

  const data: any = {}
  if (typeof body.isOpen === 'boolean') data.isOpen = body.isOpen
  if (typeof body.capacity === 'number' && user.role === 'admin') {
    data.capacity = Math.max(1, Math.min(30, Math.floor(body.capacity)))
  }

  if (!(await prisma.destination.findUnique({ where: { id: destId }, select: { id: true } }))) {
    return NextResponse.json({ error: 'Destination not found' }, { status: 404 })
  }

  const updated = await prisma.destination.update({ where: { id: destId }, data })
  return NextResponse.json(updated)
}
