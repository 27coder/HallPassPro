import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { isActiveHold } from '@/lib/sanitize'

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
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

  if (!user) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({ ...user, activeHold: isActiveHold(user) })
}
