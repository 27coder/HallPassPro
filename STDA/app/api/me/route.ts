import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { isActiveHold } from '@/lib/sanitize'
import { requireUser } from '@/lib/session'

export async function GET() {
  const { user, error } = await requireUser()
  if (error) return error

  const profile = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      grade: true,
      room: true,
      isOnHold: true,
      holdReason: true,
      holdUntil: true,
      teacher: { select: { name: true, room: true } },
      destination: { select: { id: true, name: true, room: true, capacity: true, maxVisitMin: true, isOpen: true } },
    },
  })

  if (!profile) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({ ...profile, activeHold: isActiveHold(profile) })
}
