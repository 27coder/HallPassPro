import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { issuePass } from '@/lib/issue-pass'
import { todaysPasses } from '@/lib/pass-list'
import { refuse } from '@/lib/respond'
import { id, text } from '@/lib/security/input'
import { requireUser, requireWriteWithBody } from '@/lib/session'

const Body = z.object({
  studentId: id('Please select a student'),
  fromRoom: text('From Room'),
  to: text('Destination'),
  notes: text('Notes').nullish(),
  maxDurationMin: z.number({ error: 'Time Limit must be a number' }).nullish(),
  bypassHold: z.boolean({ error: 'bypassHold must be true or false' }).nullish(),
  overrideReason: text('Reason').nullish(),
})

/** Any teacher can give any active student a pass. The audit log keeps who did. */
export async function POST(req: NextRequest) {
  const { user, body, error } = await requireWriteWithBody(req, Body, ['teacher', 'admin'])
  if (error) return error

  const result = await issuePass(body, user)
  if (result.message !== undefined) return refuse(result.message, result.status)
  return NextResponse.json({ id: result.id }, { status: 201 })
}

export async function GET() {
  const { user, error } = await requireUser()
  if (error) return error
  return NextResponse.json(await todaysPasses(user))
}
