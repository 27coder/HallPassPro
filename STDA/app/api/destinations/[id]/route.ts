import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { changeDestination, removeDestination } from '@/lib/destinations'
import { refuse } from '@/lib/respond'
import { isId, readJson } from '@/lib/security/input'
import { requireWrite } from '@/lib/session'
import { Details } from '../details'

type Props = { params: Promise<{ id: string }> }

/** Either all the details, or only { isOpen }. */
const Body = z.union([z.strictObject({ isOpen: z.boolean() }), Details], { error: 'Some details are missing or not valid.' })

/** An admin can change everything. Desk staff can only open or close their own desk. */
export async function PATCH(req: NextRequest, props: Props) {
  const { user, error } = await requireWrite(req, 'destination', 'admin')
  if (error) return error
  const { id } = await props.params
  if (!isId(id)) return refuse('Invalid ID')
  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody
  if (user.role !== 'admin' && (user.destinationId !== id || !('isOpen' in body))) {
    return refuse('You can only open or close your own desk.', 403)
  }

  const refused = await changeDestination(id, body, user.id)
  return refused ? refuse(refused.message, refused.status) : NextResponse.json({ ok: true })
}

export async function DELETE(req: NextRequest, props: Props) {
  const { user, error } = await requireWrite(req, 'admin')
  if (error) return error
  const { id } = await props.params
  if (!isId(id)) return refuse('Invalid ID')

  const refused = await removeDestination(id, user.id)
  return refused ? refuse(refused.message, refused.status) : NextResponse.json({ ok: true })
}
