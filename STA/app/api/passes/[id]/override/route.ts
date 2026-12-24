import { PassStatus } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { overridePass } from '@/lib/change-pass'
import { refuse } from '@/lib/respond'
import { cleanText } from '@/lib/sanitize'
import { isId, text } from '@/lib/security/input'
import { requireWriteWithBody } from '@/lib/session'

const Body = z.object({ status: z.enum(PassStatus, { error: 'Invalid status' }), reason: text('Reason') })

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { user, body, error } = await requireWriteWithBody(req, Body, ['admin'])
  if (error) return error
  const { id } = await props.params
  if (!isId(id)) return refuse('Invalid pass ID')

  const reason = cleanText(body.reason, 250)
  if (!reason) return refuse('Please give a reason.')

  const refused = await overridePass(id, body.status, reason, user)
  return refused ? refuse(refused.message, refused.status) : NextResponse.json({ ok: true })
}
