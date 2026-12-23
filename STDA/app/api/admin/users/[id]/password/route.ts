import { NextRequest, NextResponse } from 'next/server'
import { resetPassword } from '@/lib/accounts'
import { refuse } from '@/lib/respond'
import { isId } from '@/lib/security/input'
import { requireWrite } from '@/lib/session'

/** The new password is in this one answer and nowhere else. */
export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireWrite(req, 'admin')
  if (error) return error
  const { id } = await props.params
  if (!isId(id)) return refuse('Invalid ID')

  const result = await resetPassword(id, user.id)
  return 'password' in result ? NextResponse.json(result) : refuse(result.message, result.status)
}
