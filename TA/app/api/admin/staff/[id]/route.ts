import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { STAFF_ROLES, type StaffRole } from '@/lib/app-config'
import { refuse } from '@/lib/respond'
import { id, isId, readJson, text } from '@/lib/security/input'
import { requireWrite } from '@/lib/session'
import { updateStaff } from '@/lib/staff'

const Details = z.object({
  name: text('Name'),
  email: text('Email'),
  role: z.enum(Object.keys(STAFF_ROLES) as StaffRole[], { error: 'Please choose a role' }),
  room: text('Room').nullish(),
  destinationId: id('Please choose a desk').nullish(),
})

/** Either all the details, or only { active }. */
const Body = z.union([z.strictObject({ active: z.boolean() }), Details], { error: 'Some details are missing.' })

export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireWrite(req, 'admin')
  if (error) return error
  const params = await props.params
  if (!isId(params.id)) return refuse('Invalid ID')
  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody

  const refused = await updateStaff(params.id, 'active' in body ? body : { details: body }, user.id)
  return refused ? refuse(refused.message, refused.status) : NextResponse.json({ ok: true })
}
