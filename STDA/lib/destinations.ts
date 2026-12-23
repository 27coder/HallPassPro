import 'server-only'
import type { Refused } from './change-pass'
import { isUniqueViolation, prisma, TRANSACTION, type Db } from './db'
import { TAKES_SPACE } from './pass-rules'
import { openToday } from './passes'
import { cleanRoom } from './sanitize'

// The desks that students can be sent to. One that is removed is only hidden, because its
// old passes stay.

export type DestinationInput = { name: string; room: string; capacity: number; maxVisitMin: number }

const NOT_FOUND: Refused = { message: 'Destination not found', status: 404 }
const NAME_USED: Refused = { message: 'There is already a destination with that name.', status: 409 }

export async function listDestinations() {
  const destinations = await prisma.destination.findMany({
    where: { active: true },
    orderBy: { name: 'asc' },
    include: { _count: { select: { passes: { where: { ...openToday(), status: { in: TAKES_SPACE } } } } } },
  })
  return destinations.map(({ id, name, room, capacity, maxVisitMin, isOpen, _count }) => ({
    id,
    name,
    room,
    capacity,
    maxVisitMin,
    isOpen,
    occupancy: _count.passes,
  }))
}

function clean(input: DestinationInput) {
  const data = { ...input, name: cleanRoom(input.name, 40), room: cleanRoom(input.room, 30) }
  if (!data.name) return { problem: 'Name is required' }
  if (!data.room) return { problem: 'Room is required' }
  return { data }
}

const withName = (db: Db, name: string) =>
  db.destination.findFirst({ where: { name: { equals: name, mode: 'insensitive' } } })

export async function addDestination(input: DestinationInput, adminId: string): Promise<Refused | null> {
  const { data, problem } = clean(input)
  if (!data) return { message: problem, status: 400 }
  try {
    return await prisma.$transaction(async (tx) => {
      const old = await withName(tx, data.name)
      if (old?.active) return NAME_USED
      const { id } = old
        ? await tx.destination.update({ where: { id: old.id }, data: { ...data, active: true, isOpen: true } })
        : await tx.destination.create({ data })
      await tx.auditLog.create({
        data: { action: 'destination_added', actorId: adminId, targetId: id, details: `Added destination ${data.name}` },
      })
      return null
    }, TRANSACTION)
  } catch (error) {
    if (!isUniqueViolation(error)) throw error
    return NAME_USED
  }
}

/** Changes the details, or only opens or closes it. */
export async function changeDestination(
  id: string,
  change: DestinationInput | { isOpen: boolean },
  userId: string,
): Promise<Refused | null> {
  try {
    return await prisma.$transaction(async (tx) => {
      const before = await tx.destination.findFirst({ where: { id, active: true } })
      if (!before) return NOT_FOUND

      if ('isOpen' in change) {
        if (before.isOpen === change.isOpen) return null
        await tx.destination.update({ where: { id }, data: { isOpen: change.isOpen } })
        const [action, word] = change.isOpen ? ['destination_opened', 'Opened'] : ['destination_closed', 'Closed']
        await tx.auditLog.create({ data: { action, actorId: userId, targetId: id, details: `${word} ${before.name}` } })
        return null
      }

      const { data, problem } = clean(change)
      if (!data) return { message: problem, status: 400 }
      const same = await withName(tx, data.name)
      if (same && same.id !== id) {
        return same.active ? NAME_USED : { message: 'A removed destination has that name. Add it again instead.', status: 409 }
      }
      const words = [
        before.name !== data.name && `name ${before.name} → ${data.name}`,
        before.room !== data.room && `room ${before.room} → ${data.room}`,
        before.capacity !== data.capacity && `capacity ${before.capacity} → ${data.capacity}`,
        before.maxVisitMin !== data.maxVisitMin && `longest visit ${before.maxVisitMin} → ${data.maxVisitMin} min`,
      ].filter(Boolean)
      if (words.length === 0) return null
      await tx.destination.update({ where: { id }, data })
      await tx.auditLog.create({
        data: {
          action: 'destination_changed',
          actorId: userId,
          targetId: id,
          details: `Changed ${before.name}: ${words.join(', ')}`,
        },
      })
      return null
    }, TRANSACTION)
  } catch (error) {
    if (!isUniqueViolation(error)) throw error
    return NAME_USED
  }
}

export async function removeDestination(id: string, adminId: string): Promise<Refused | null> {
  return prisma.$transaction(async (tx) => {
    // Approving a pass locks the same row, so nobody can be sent here in the meantime.
    await tx.$queryRaw`SELECT "id" FROM "Destination" WHERE "id" = ${id} FOR UPDATE`
    const desk = await tx.destination.findFirst({
      where: { id, active: true },
      include: { _count: { select: { staff: { where: { active: true } }, passes: { where: openToday() } } } },
    })
    if (!desk) return NOT_FOUND
    if (desk._count.staff > 0) {
      return { message: 'Someone still works at this desk. Give them another desk first, or deactivate them.', status: 409 }
    }
    if (desk._count.passes > 0) return { message: 'A pass to this destination is still open today.', status: 409 }

    await tx.destination.update({ where: { id }, data: { active: false } })
    await tx.auditLog.create({
      data: { action: 'destination_removed', actorId: adminId, targetId: id, details: `Removed destination ${desk.name}` },
    })
    return null
  }, TRANSACTION)
}
