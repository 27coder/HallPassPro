import type { Prisma } from '@prisma/client'
import type { Db } from './db'

// Staff who work at a desk, such as the nurse. lib/staff.ts is the same file in all three
// apps, and this is the part that only STDA has.

export const DESK_FIELDS = {
  destinationId: true,
  destination: { select: { name: true } },
} satisfies Prisma.UserSelect

type Desk = { problem: string } | { problem?: undefined; data: { destinationId: string | null }; name: string | null }

/** Desk staff always have a desk, and nobody else has one. */
export async function findDesk(db: Db, input: { role: string; destinationId?: string | null }): Promise<Desk> {
  if (input.role !== 'destination') return { data: { destinationId: null }, name: null }
  const desk =
    input.destinationId && (await db.destination.findFirst({ where: { id: input.destinationId, active: true } }))
  if (!desk) return { problem: 'Please choose a desk' }
  return { data: { destinationId: desk.id }, name: desk.name }
}

export const deskName = (person: { destination: { name: string } | null }) => person.destination?.name ?? null
