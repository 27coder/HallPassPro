import { NextRequest, NextResponse } from 'next/server'
import { prisma, TRANSACTION } from '@/lib/db'
import { refuse } from '@/lib/respond'
import { isId } from '@/lib/security/input'
import { requireWrite } from '@/lib/session'

/** Old passes keep the name of the place, so it can go from the list at any time. */
export async function DELETE(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireWrite(req, 'admin')
  if (error) return error
  const { id } = await props.params
  if (!isId(id)) return refuse('Invalid ID')

  const removed = await prisma.$transaction(async (tx) => {
    const destination = await tx.destination.findUnique({ where: { id } })
    if (!destination || (await tx.destination.deleteMany({ where: { id } })).count === 0) return false
    await tx.auditLog.create({
      data: {
        action: 'destination_removed',
        actorId: user.id,
        targetId: id,
        details: `Removed destination ${destination.name}`,
      },
    })
    return true
  }, TRANSACTION)
  return removed ? NextResponse.json({ ok: true }) : refuse('That destination is already gone.', 404)
}
