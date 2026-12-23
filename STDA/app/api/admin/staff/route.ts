import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { STAFF_ROLES, type StaffRole } from '@/lib/app-config'
import { refuse } from '@/lib/respond'
import { id, readJson, text } from '@/lib/security/input'
import { requireRole, requireWrite } from '@/lib/session'
import { addStaff, listStaff } from '@/lib/staff'

export async function GET() {
  const { error } = await requireRole('admin')
  if (error) return error
  return NextResponse.json(await listStaff())
}

const Body = z.object({
  name: text('Name'),
  email: text('Email'),
  role: z.enum(Object.keys(STAFF_ROLES) as StaffRole[], { error: 'Please choose a role' }),
  room: text('Room').nullish(),
  destinationId: id('Please choose a desk').nullish(),
})

/** The answer has the new person's one-time password. It isn't shown again. */
export async function POST(req: NextRequest) {
  const { user, error } = await requireWrite(req, 'admin')
  if (error) return error
  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody

  const result = await addStaff(body, user.id)
  return 'password' in result ? NextResponse.json(result, { status: 201 }) : refuse(result.message, result.status)
}
