import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { refuse } from '@/lib/respond'
import { readJson } from '@/lib/security/input'
import { requireWrite } from '@/lib/session'
import { importStudents } from '@/lib/student-admin'

export const maxDuration = 60

const Body = z.object({
  csv: z
    .string({ error: 'Please choose a file' })
    .max(500_000, 'That file is too big.')
    .refine((s) => !s.includes('\0'), 'This is not a CSV file.'),
  save: z.boolean({ error: 'save must be true or false' }),
})

/** First with save: false, to show what would happen. Then the same file again with save: true. */
export async function POST(req: NextRequest) {
  const { user, error } = await requireWrite(req, 'admin')
  if (error) return error
  const { data: body, error: badBody } = await readJson(req, Body)
  if (badBody) return badBody

  const { problem, ...result } = await importStudents(body.csv, body.save, user.id)
  return problem ? refuse(problem) : NextResponse.json(result)
}
