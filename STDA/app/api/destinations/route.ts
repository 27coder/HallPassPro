import { NextRequest, NextResponse } from 'next/server'
import { addDestination, listDestinations } from '@/lib/destinations'
import { refuse } from '@/lib/respond'
import { readJson } from '@/lib/security/input'
import { requireUser, requireWrite } from '@/lib/session'
import { Details } from './details'

export async function GET() {
  const { error } = await requireUser()
  if (error) return error
  return NextResponse.json(await listDestinations())
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireWrite(req, 'admin')
  if (error) return error
  const { data: body, error: badBody } = await readJson(req, Details)
  if (badBody) return badBody

  const refused = await addDestination(body, user.id)
  return refused ? refuse(refused.message, refused.status) : NextResponse.json({ ok: true }, { status: 201 })
}
