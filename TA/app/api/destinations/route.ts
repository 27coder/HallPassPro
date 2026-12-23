import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isUniqueViolation, prisma, TRANSACTION } from '@/lib/db'
import { refuse } from '@/lib/respond'
import { cleanRoom } from '@/lib/sanitize'
import { readJson, text } from '@/lib/security/input'
import { requireUser, requireWrite } from '@/lib/session'

/** The places people can choose with one tap. An admin changes the list. */
export async function GET() {
  const { error } = await requireUser()
  if (error) return error
  return NextResponse.json(await prisma.destination.findMany({ orderBy: { name: 'asc' } }))
}

const Body = z.object({ name: text('Name') })

export async function POST(req: NextRequest) {
  const { user, error } = await requireWrite(req, 'admin')
  if (error) return error
  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody

  // The same rules as for a destination that somebody types.
  const name = cleanRoom(body.name, 40)
  if (!name) return refuse('Name is required')

  const exists = `${name} is already in the list.`
  if (await prisma.destination.findFirst({ where: { name: { equals: name, mode: 'insensitive' } } })) {
    return refuse(exists, 409)
  }
  try {
    await prisma.$transaction(async (tx) => {
      const { id } = await tx.destination.create({ data: { name } })
      await tx.auditLog.create({
        data: { action: 'destination_added', actorId: user.id, targetId: id, details: `Added destination ${name}` },
      })
    }, TRANSACTION)
  } catch (e) {
    if (!isUniqueViolation(e)) throw e
    return refuse(exists, 409)
  }
  return NextResponse.json({ ok: true }, { status: 201 })
}
