import { NextRequest, NextResponse } from 'next/server'
import { unlock } from '@/lib/accounts'
import { refuse } from '@/lib/respond'
import { isId } from '@/lib/security/input'
import { requireWrite } from '@/lib/session'

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireWrite(req, 'admin')
  if (error) return error
  const { id } = await props.params
  if (!isId(id)) return refuse('Invalid ID')

  const refused = await unlock(id, user.id)
  return refused ? refuse(refused.message, refused.status) : NextResponse.json({ ok: true })
}
