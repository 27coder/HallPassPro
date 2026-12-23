import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { refuse } from '@/lib/respond'
import { cleanText } from '@/lib/sanitize'
import { futureDate, id, readJson, text } from '@/lib/security/input'
import { requireWrite } from '@/lib/session'
import { changeHold } from '@/lib/student-admin'

const Body = z.object({
  studentId: id('Please choose a student'),
  isOnHold: z.boolean({ error: 'isOnHold must be true or false' }),
  reason: text('Reason').nullish(),
  holdUntil: futureDate('The end of the hold'),
})

export async function POST(req: NextRequest) {
  const { user, error } = await requireWrite(req, 'admin')
  if (error) return error
  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody

  const reason = cleanText(body.reason, 250)
  if (body.isOnHold && !reason) return refuse('Please give a reason.')

  const hold = body.isOnHold ? { reason, until: body.holdUntil ?? null } : null
  const refused = await changeHold(body.studentId, hold, user.id)
  return refused ? refuse(refused.message, refused.status) : NextResponse.json({ ok: true })
}
