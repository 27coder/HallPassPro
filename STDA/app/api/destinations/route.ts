import { NextRequest, NextResponse } from 'next/server'
import { addDestination, listDestinations } from '@/lib/destinations'
import { refuse } from '@/lib/respond'
import { requireUser, requireWriteWithBody } from '@/lib/session'
import { Details } from './details'

export async function GET() {
  const { error } = await requireUser()
  if (error) return error
  return NextResponse.json(await listDestinations())
}

export async function POST(req: NextRequest) {
  const { user, body, error } = await requireWriteWithBody(req, Details, ['admin'])
  if (error) return error

  const refused = await addDestination(body, user.id)
  return refused ? refuse(refused.message, refused.status) : NextResponse.json({ ok: true }, { status: 201 })
}
